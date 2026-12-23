import { createClient } from "npm:@supabase/supabase-js@2";
import { hmacSha512Hex, paystackKey, safeEqualStr, settlePaystackPayment } from "../_shared/paystack.ts";

// Paystack calls this when a payment succeeds, even if the customer closed the page.
// The request is trusted only if its HMAC-SHA512 signature matches our secret key, and the
// payment is then re-checked with Paystack's API before anything is activated.

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const key = paystackKey();
  if (!key) return new Response("not configured", { status: 503 });

  const raw = await req.text();
  const sig = (req.headers.get("x-paystack-signature") ?? "").toLowerCase();
  const expected = await hmacSha512Hex(key, raw);
  if (!sig || !safeEqualStr(sig, expected)) return new Response("forbidden", { status: 403 });

  try {
    const evt = JSON.parse(raw);
    const ref = evt?.data?.reference;
    if (evt?.event === "charge.success" && typeof ref === "string" && /^PC-[A-Za-z0-9]{10,40}$/.test(ref)) {
      const sr = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const status = await settlePaystackPayment(sr, ref);
      console.log("paystack-webhook", JSON.stringify({ ref, status }));
    }
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("paystack-webhook", (e as Error).message);
    return new Response("retry", { status: 500 });
  }
});
