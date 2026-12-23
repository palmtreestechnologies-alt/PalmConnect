import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { LifeBuoy, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const KEY = "pendingSupportInvite";

export default function JoinSupport() {
  const { token = "" } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "working" | "invalid" | "wrong_email" | "verify">("idle");
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);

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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
      setBusy(false);
      if (error) toast.error(error.message);
      return;
    }
    if (form.password.length < 8) { setBusy(false); return toast.error("Use a password of at least 8 characters"); }
    localStorage.setItem(KEY, token);
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        emailRedirectTo: `${window.location.origin}/join/support/${token}`,
        data: { full_name: form.name.trim(), support_invite: token },
      },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    if (!data.session) setState("verify");
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-4">
      <Card className="max-w-md w-full p-8 space-y-5 text-center bg-card-grad">
        <div className="mx-auto h-12 w-12 rounded-full bg-secondary/15 text-secondary grid place-items-center"><LifeBuoy className="h-6 w-6" /></div>
        <h1 className="font-display text-2xl font-bold">Join the Palm Connect support team</h1>
        {(loading || state === "working") && <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />}
        {!loading && !user && state !== "verify" && (
          <div className="text-left">
          <GoogleButton label="Continue with Google" redirectTo={`${window.location.origin}/join/support/${token}`} />
          <OrDivider />
          <form onSubmit={submit} className="space-y-3 text-left">
            <p className="text-sm text-muted-foreground text-center">{mode === "signup" ? "Create your staff account. It is for working with Palm Connect customers only." : "Sign in to accept the invite."}</p>
            {mode === "signup" && (
              <div className="space-y-1.5"><Label htmlFor="jn">Full name</Label><Input id="jn" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></div>
            )}
            <div className="space-y-1.5"><Label htmlFor="je">Email</Label><Input id="je" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></div>
            <div className="space-y-1.5"><Label htmlFor="jp">Password</Label><Input id="jp" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></div>
            <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === "signup" ? "Create account and join" : "Sign in and join"}</Button>
            <button type="button" className="w-full text-xs text-muted-foreground underline" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>
              {mode === "signup" ? "I already have an account" : "I need to create an account"}
            </button>
          </form>
          </div>
        )}
        {state === "verify" && <p className="text-sm text-muted-foreground">Check your email and confirm your address. The link in that email brings you back here and finishes joining the team.</p>}
        {state === "invalid" && <p className="text-sm text-destructive">This invite link is not valid. It may have expired or already been used. Ask for a new one.</p>}
        {state === "wrong_email" && <p className="text-sm text-destructive">This invite was made for a different email address. Sign in with the email it was sent to.</p>}
        {(state === "invalid" || state === "wrong_email") && <Button variant="outline" onClick={() => navigate("/dashboard")}>Go to my dashboard</Button>}
      </Card>
    </div>
  );
}
