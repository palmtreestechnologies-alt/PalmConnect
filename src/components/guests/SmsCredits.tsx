import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, MessageSquareText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

type Pack = { id: string; code: string; name: string; credits: number; price_cents: number };

/** Shows the SMS balance and lets the owner buy a bundle by card or M-Pesa through Paystack (paid to Palm Trees). */
export function SmsCredits() {
  const { businessId } = useAuth();
  const [credits, setCredits] = useState<number | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!businessId) return;
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from("sms_balance").select("credits").eq("business_id", businessId).maybeSingle(),
      supabase.from("sms_packs").select("id, code, name, credits, price_cents").order("sort_order"),
    ]);
    setCredits(b?.credits ?? 0);
    setPacks((p as Pack[]) ?? []);
  }, [businessId]);
  useEffect(() => { load(); }, [load]);

  async function buy(pack: Pack) {
    setBusy(pack.code);
    const { data, error } = await supabase.functions.invoke("paystack-checkout", { body: { action: "sms_init", pack_code: pack.code } });
    if (error || !data?.ok || !data?.authorization_url) {
      setBusy(null);
      return toast.error(data?.message ?? "Could not start the payment. Try again.");
    }
    window.location.assign(data.authorization_url);
  }

  return (
    <>
      <Button variant="outline" onClick={() => { setOpen(true); load(); }}>
        <MessageSquareText className="h-4 w-4" /> SMS: {credits ?? "…"} · Buy SMS
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Buy SMS credits</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              You have <span className="font-semibold text-foreground">{credits ?? 0}</span> SMS left. Each login you text to a guest uses one.
            </p>
            <div className="space-y-2">
              {packs.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">KSh {(p.price_cents / 100 / p.credits).toFixed(2)} per SMS</p>
                  </div>
                  <Button variant="hero" disabled={!!busy} onClick={() => buy(p)}>
                    {busy === p.code ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    KSh {(p.price_cents / 100).toLocaleString()}
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Pay by card or M-Pesa on a secure page. Credits never expire.</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Inline version for the Billing page: balance plus the bundles to buy. */
export function SmsBundles() {
  const { businessId } = useAuth();
  const [credits, setCredits] = useState<number | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) return;
    Promise.all([
      supabase.from("sms_balance").select("credits").eq("business_id", businessId).maybeSingle(),
      supabase.from("sms_packs").select("id, code, name, credits, price_cents").order("sort_order"),
    ]).then(([{ data: b }, { data: p }]) => { setCredits(b?.credits ?? 0); setPacks((p as Pack[]) ?? []); });
  }, [businessId]);

  async function buy(pack: Pack) {
    setBusy(pack.code);
    const { data, error } = await supabase.functions.invoke("paystack-checkout", { body: { action: "sms_init", pack_code: pack.code } });
    if (error || !data?.ok || !data?.authorization_url) {
      setBusy(null);
      return toast.error(data?.message ?? "Could not start the payment. Try again.");
    }
    window.location.assign(data.authorization_url);
  }

  return (
    <Card className="p-5 bg-card-grad space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-lg flex items-center gap-2"><MessageSquareText className="h-5 w-5" />SMS credits</h2>
          <p className="text-sm text-muted-foreground">Each login you text to a guest uses one. Credits never expire.</p>
        </div>
        <p className="text-right"><span className="font-display text-3xl font-bold">{credits ?? "…"}</span><span className="block text-xs text-muted-foreground">SMS left</span></p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {packs.map((p) => (
          <div key={p.id} className="rounded-lg border p-4 flex flex-col gap-3">
            <div>
              <p className="font-semibold">{p.name}</p>
              <p className="text-xs text-muted-foreground">KSh {(p.price_cents / 100 / p.credits).toFixed(2)} per SMS</p>
            </div>
            <Button variant="hero" disabled={!!busy} onClick={() => buy(p)}>
              {busy === p.code && <Loader2 className="h-4 w-4 animate-spin" />}
              Buy · KSh {(p.price_cents / 100).toLocaleString()}
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Pay by card or M-Pesa on a secure page.</p>
    </Card>
  );
}
