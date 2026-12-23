import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LifeBuoy, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const KEY = "pendingSupportInvite";

export default function JoinSupport() {
  const { token = "" } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "working" | "invalid" | "wrong_email">("idle");

  useEffect(() => {
    if (loading || !user) return;
    setState("working");
    (supabase as any).rpc("support_accept_invite", { _token: token }).then(({ data, error }: any) => {
      if (!error && data === "ok") {
        localStorage.removeItem(KEY);
        window.location.assign("/support");
      } else setState(data === "wrong_email" ? "wrong_email" : "invalid");
    });
  }, [loading, user, token]);

  function remember() { localStorage.setItem(KEY, token); }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-4">
      <Card className="max-w-md w-full p-8 space-y-5 text-center bg-card-grad">
        <div className="mx-auto h-12 w-12 rounded-full bg-secondary/15 text-secondary grid place-items-center"><LifeBuoy className="h-6 w-6" /></div>
        <h1 className="font-display text-2xl font-bold">Join the Palm Connect support team</h1>
        {(loading || state === "working") && <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />}
        {!loading && !user && (
          <>
            <p className="text-sm text-muted-foreground">Sign in, or create an account if you don't have one, and you will be added to the team.</p>
            <div className="flex flex-col gap-2">
              <Button asChild onClick={remember}><Link to="/login">Sign in</Link></Button>
              <Button asChild variant="outline" onClick={remember}><Link to="/register">Create an account</Link></Button>
            </div>
          </>
        )}
        {state === "invalid" && <p className="text-sm text-destructive">This invite link is not valid. It may have expired or already been used. Ask for a new one.</p>}
        {state === "wrong_email" && <p className="text-sm text-destructive">This invite was made for a different email address. Sign in with the email it was sent to.</p>}
        {(state === "invalid" || state === "wrong_email") && <Button variant="outline" onClick={() => navigate("/dashboard")}>Go to my dashboard</Button>}
      </Card>
    </div>
  );
}
