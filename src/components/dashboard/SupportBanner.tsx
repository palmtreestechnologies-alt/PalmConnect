import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { LifeBuoy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/** Shown on every dashboard page while a support person is working inside a customer's account. */
export function SupportBanner() {
  const { supportSession } = useAuth();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!supportSession) return;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [supportSession]);
  if (!supportSession) return null;
  const mins = Math.max(0, Math.round((new Date(supportSession.expires_at).getTime() - now) / 60000));
  async function end() {
    await (supabase as any).rpc("support_end");
    window.location.assign("/support");
  }
  return (
    <div role="status" className="bg-amber-500 text-black px-4 py-2 text-sm flex items-center justify-between gap-3 flex-wrap">
      <span className="flex items-center gap-2 font-medium">
        <LifeBuoy className="h-4 w-4" />
        Support session: you are working inside {supportSession.business_name}. Everything you change is recorded. {mins} min left.
      </span>
      <Button size="sm" variant="secondary" onClick={end}>End session</Button>
    </div>
  );
}
