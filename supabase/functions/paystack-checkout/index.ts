import { createClient } from "npm:@supabase/supabase-js@2";
import { PAYSTACK_API, paystackKey, settlePaystackPayment } from "../_shared/paystack.ts";

// A business owner pays Palm Trees for a subscription plan through Paystack (cards or M-Pesa).
// action "init":   creates the invoice + payment and returns Paystack's hosted checkout link.
// action "sms_init": same, for an SMS bundle (amount from sms_packs).
// action "verify": after the customer returns, asks Paystack whether the payment went through.
// The amount always comes from the plan table, never from the browser.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const APP_URL = (Deno.env.get("APP_URL") ?? "https://palm-connect-staging.vercel.app").replace(/\/$/, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json({ ok: false, message: "Unauthorized" }, 401);

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: u, error: ue } = await userClient.auth.getUser(authHeader.replace("Bearer ", ""));
    if (ue || !u?.user) return json({ ok: false, message: "Unauthorized" }, 401);

    const key = paystackKey();
    if (!key) {
      console.error("paystack-checkout: PAYSTACK_SECRET_KEY not configured");
      return json({ ok: false, message: "Payments are temporarily unavailable" }, 503);
    }

    const sr = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: biz } = await userClient.rpc("get_user_business_id", { _user_id: u.user.id });
    const { data: isOwner } = await userClient.rpc("has_role", { _user_id: u.user.id, _role: "business_owner" });
    if (!biz || !isOwner) return json({ ok: false, message: "Only the business owner can pay" }, 403);

    const body = await req.json().catch(() => ({}));

    if (body?.action === "verify") {
      const ref = String(body?.reference ?? "");
      if (!/^PC-[A-Za-z0-9]{10,40}$/.test(ref)) return json({ ok: false, status: "unknown" });
      const { data: mine } = await sr.from("payments").select("id").eq("provider_ref", ref).eq("business_id", biz).maybeSingle();
      if (!mine) return json({ ok: false, status: "unknown" });
      const status = await settlePaystackPayment(sr, ref);
      return json({ ok: true, status });
    }

    if (body?.action === "sms_init") {
      const { data: pack } = await sr.from("sms_packs").select("id, name, code, credits, price_cents")
        .eq("code", String(body?.pack_code ?? "")).eq("active", true).maybeSingle();
      if (!pack || pack.price_cents < 100) return json({ ok: false, message: "Bundle unavailable" }, 400);
      const sinceSms = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count: smsCount } = await sr.from("payments").select("id", { count: "exact", head: true })
        .eq("business_id", biz).gte("created_at", sinceSms).filter("metadata->>kind", "eq", "sms_pack");
      if ((smsCount ?? 0) >= 5) return json({ ok: false, message: "Too many attempts. Try again in a few minutes." }, 429);
      const smsEmail = u.user.email;
      if (!smsEmail) return json({ ok: false, message: "Your account needs an email address to pay" }, 400);
      const smsRef = "PC-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
      const smsInit = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: smsEmail, amount: pack.price_cents, currency: "KES", reference: smsRef,
          callback_url: `${APP_URL}/checkout/return?kind=sms`,
          metadata: { business_id: biz, sms_pack: pack.code },
        }),
      });
      const sd = await smsInit.json().catch(() => null);
      if (!smsInit.ok || !sd?.status || !sd?.data?.authorization_url) {
        console.error("paystack sms init failed", sd?.message ?? smsInit.status);
        return json({ ok: false, message: "Could not start the payment. Please try again." }, 502);
      }
      await sr.from("payments").insert({
        business_id: biz, provider: "paystack", provider_ref: smsRef,
        amount_cents: pack.price_cents, currency: "KES", status: "pending",
        metadata: { kind: "sms_pack", pack_id: pack.id, pack_name: pack.name, credits: pack.credits },
      });
      return json({ ok: true, authorization_url: sd.data.authorization_url, reference: smsRef });
    }

    // ---- init ----
    const { data: sub } = await sr.from("subscriptions").select("id, plan_id").eq("business_id", biz).maybeSingle();
    if (!sub) return json({ ok: false, message: "No subscription found" }, 404);
    const planId = typeof body?.plan_code === "string"
      ? (await sr.from("subscription_plans").select("id").eq("code", body.plan_code).maybeSingle()).data?.id
      : sub.plan_id;
    const { data: plan } = await sr.from("subscription_plans").select("id, name, monthly_price_cents").eq("id", planId ?? sub.plan_id).maybeSingle();
    if (!plan || plan.monthly_price_cents < 100) return json({ ok: false, message: "Plan unavailable" }, 400);

    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await sr.from("payments").select("id", { count: "exact", head: true })
      .eq("business_id", biz).gte("created_at", since).filter("metadata->>kind", "eq", "subscription");
    if ((count ?? 0) >= 5) return json({ ok: false, message: "Too many attempts. Try again in a few minutes." }, 429);

    const email = u.user.email;
    if (!email) return json({ ok: false, message: "Your account needs an email address to pay" }, 400);

    const now = new Date();
    const end = new Date(now.getTime() + 30 * 86_400_000);
    const { data: inv, error: invErr } = await sr.from("invoices").insert({
      business_id: biz, subscription_id: sub.id, plan_id: plan.id, amount_cents: plan.monthly_price_cents,
      period_start: now.toISOString(), period_end: end.toISOString(),
    }).select("id, invoice_number").single();
    if (invErr || !inv) {
      console.error("invoice insert", invErr?.message);
      return json({ ok: false, message: "Could not start payment" }, 500);
    }

    const reference = "PC-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    const init = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount: plan.monthly_price_cents,
        currency: "KES",
        reference,
        callback_url: `${APP_URL}/checkout/return`,
        metadata: { business_id: biz, invoice_number: inv.invoice_number, plan: plan.name },
      }),
    });
    const d = await init.json().catch(() => null);
    if (!init.ok || !d?.status || !d?.data?.authorization_url) {
      console.error("paystack init failed", d?.message ?? init.status);
      await sr.from("invoices").delete().eq("id", inv.id);
      return json({ ok: false, message: "Could not start the payment. Please try again." }, 502);
    }

    await sr.from("payments").insert({
      business_id: biz, provider: "paystack", provider_ref: reference,
      amount_cents: plan.monthly_price_cents, currency: "KES", status: "pending",
      metadata: { kind: "subscription", invoice_id: inv.id, plan_id: plan.id, plan_name: plan.name },
    });
    return json({
      ok: true, authorization_url: d.data.authorization_url, reference,
      amount: Math.floor(plan.monthly_price_cents / 100), plan: plan.name,
    });
  } catch (e) {
    console.error("paystack-checkout", (e as Error).message);
    return json({ ok: false, message: "Internal error" }, 500);
  }
});
