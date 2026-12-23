import { useEffect, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "super_admin" | "business_owner" | "staff" | "support";
export type SupportSession = { session_id: string; business_id: string; business_name: string; reason: string; expires_at: string };

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [supportSession, setSupportSession] = useState<SupportSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setTimeout(() => loadProfile(sess.user.id), 0);
      } else {
        setRoles([]); setBusinessId(null); setSupportSession(null); setLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadProfile(s.user.id);
      else setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadProfile(uid: string) {
    // The business follows an active support session when there is one, otherwise it is the user's own.
    const [{ data: bizId }, { data: roleRows }] = await Promise.all([
      supabase.rpc("get_user_business_id", { _user_id: uid }),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    const nextRoles = (roleRows?.map((r: any) => r.role) ?? []) as AppRole[];
    setBusinessId((bizId as string | null) ?? null);
    setRoles(nextRoles);
    if (nextRoles.includes("support") || nextRoles.includes("super_admin")) {
      const { data: cur } = await (supabase as any).rpc("support_current");
      setSupportSession(((cur as SupportSession[] | null) ?? [])[0] ?? null);
    } else {
      setSupportSession(null);
    }
    setLoading(false);
  }

  const signOut = () => supabase.auth.signOut();

  return { user, session, roles, businessId, supportSession, loading, signOut, hasRole: (r: AppRole) => roles.includes(r) };
}
