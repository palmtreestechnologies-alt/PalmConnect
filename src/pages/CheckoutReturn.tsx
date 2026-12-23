import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";

/** Where Paystack sends the customer after paying. We confirm with Paystack, then open the dashboard. */
export default function CheckoutReturn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { reload } = useSubscription();
  const isSms = params.get("kind") === "sms";
  const [state, setState] = useState<"checking" | "paid" | "failed" | "pending">("checking");

  useEffect(() => {
    const reference = params.get("reference") || params.get("trxref") || "";
    if (!reference) { setState("failed"); return; }
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i++) {
        const { data } = await supabase.functions.invoke("paystack-checkout", { body: { action: "verify", reference } });
        if (data?.status === "paid") { setState("paid"); await reload(); setTimeout(() => navigate(isSms ? "/dashboard/vouchers" : "/dashboard"), 2000); return; }
        if (data?.status === "failed" || data?.status === "unknown") { setState("failed"); return; }
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (!stop) setState("pending");
    })();
    return () => { stop = true; };
  }, [params, navigate, reload, isSms]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/50"><div className="max-w-xl mx-auto px-4 py-3"><Logo /></div></header>
      <main className="max-w-xl mx-auto px-4 py-12">
        <Card className="p-8 text-center space-y-4 bg-card-grad">
          {state === "checking" && (<><Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" /><h1 className="font-display text-2xl font-bold">Confirming your payment…</h1><p className="text-sm text-muted-foreground">This takes a few seconds. Please don't close this page.</p></>)}
          {state === "paid" && (<><CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" /><h1 className="font-display text-2xl font-bold">Payment received</h1><p className="text-sm text-muted-foreground">{isSms ? "Your SMS credits have been added. Taking you back…" : "Your subscription is active. Taking you to your dashboard…"}</p></>)}
          {state === "failed" && (<><XCircle className="h-12 w-12 text-destructive mx-auto" /><h1 className="font-display text-2xl font-bold">Payment not completed</h1><p className="text-sm text-muted-foreground">You have not been charged. You can try again whenever you're ready.</p><Button asChild variant="hero"><Link to={isSms ? "/dashboard/vouchers" : "/checkout"}>Try again</Link></Button></>)}
          {state === "pending" && (<><Loader2 className="h-10 w-10 text-primary mx-auto" /><h1 className="font-display text-2xl font-bold">Still confirming</h1><p className="text-sm text-muted-foreground">If you paid, it is applied within a minute or two. You can check your dashboard.</p><Button asChild variant="hero"><Link to="/dashboard">Go to dashboard</Link></Button></>)}
        </Card>
      </main>
    </div>
  );
}
