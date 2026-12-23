// Shared Paystack helpers. The secret key lives only in the PAYSTACK_SECRET_KEY function secret.

export const PAYSTACK_API = "https://api.paystack.co";

export function paystackKey(): string | null {
  const k = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";
  return k.startsWith("sk_") ? k : null;
}

export async function hmacSha512Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export type Settled = "paid" | "failed" | "pending" | "unknown";

/**
 * Asks Paystack directly whether a reference was paid, checks amount and currency against our own
 * record, then marks the payment paid exactly once and activates the subscription.
 * Safe to call from the webhook and from the return page at the same time.
 */
export async function settlePaystackPayment(sr: any, reference: string): Promise<Settled> {
  const key = paystackKey();
  if (!key) throw new Error("PAYSTACK_SECRET_KEY not configured");

  const { data: pay } = await sr.from("payments")
    .select("id, status, amount_cents, currency, metadata")
    .eq("provider", "paystack").eq("provider_ref", reference).maybeSingle();
  if (!pay) return "unknown";
  if (pay.status === "paid") return "paid";
  if (pay.status !== "pending") return "failed";

  const res = await fetch(`${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.status) return "pending";
  const t = body.data;

  if (t.status === "success") {
    if (Number(t.amount) < pay.amount_cents || String(t.currency).toUpperCase() !== pay.currency) {
      await sr.from("payments").update({
        status: "failed", failure_reason: "Amount mismatch",
        metadata: { ...(pay.metadata ?? {}), flagged: "amount_mismatch", reported_amount: t.amount, reported_currency: t.currency },
      }).eq("id", pay.id).eq("status", "pending");
      return "failed";
    }
    const { data: won } = await sr.from("payments").update({
      status: "paid", paid_at: new Date().toISOString(),
      metadata: { ...(pay.metadata ?? {}), paystack_reference: reference, channel: t.channel, paystack_id: t.id },
    }).eq("id", pay.id).eq("status", "pending").select("id");
    if (won?.length && pay.metadata?.kind === "subscription") {
      await sr.rpc("activate_subscription_payment", { _payment_id: pay.id });
    }
    if (won?.length && pay.metadata?.kind === "sms_pack") {
      await sr.rpc("activate_sms_payment", { _payment_id: pay.id });
    }
    return "paid";
  }
  if (t.status === "failed" || t.status === "reversed") {
    await sr.from("payments").update({ status: "failed", failure_reason: String(t.gateway_response ?? "Payment failed").slice(0, 200) })
      .eq("id", pay.id).eq("status", "pending");
    return "failed";
  }
  return "pending"; // abandoned / ongoing
}
