import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Activity, Clock, Hourglass, RefreshCw, Search, UserPlus, Wifi } from "lucide-react";
import { Link } from "react-router-dom";
import { formatDistanceToNowStrict, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type G = {
  id: string; username: string; status: string; guest_name: string | null; room: string | null; guest_phone: string | null;
  device_limit: number | null; speed_kbps: number | null; used_at: string | null; expires_at: string | null; created_at: string;
};
type U = { voucher_id: string; bytes_in: number; bytes_out: number; devices_online: number | null; last_seen_at: string | null };
const LIVE_MS = 3 * 60 * 1000;
const fmtBytes = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} B`;
type Tab = "connected" | "waiting" | "ending";

const TABS: { id: Tab; label: string }[] = [
  { id: "connected", label: "Connected" },
  { id: "waiting", label: "Not connected yet" },
  { id: "ending", label: "Ending soon" },
];
const DAY = 24 * 3600 * 1000;

const speed = (k: number | null) => (!k ? "No limit" : k >= 1024 ? `${+(k / 1024).toFixed(1)} Mbps` : `${k} kbps`);

export default function Sessions() {
  const { businessId } = useAuth();
  const [rows, setRows] = useState<G[]>([]);
  const [usage, setUsage] = useState<Record<string, U>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("connected");
  const [q, setQ] = useState("");
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    const { data } = await supabase
      .from("vouchers")
      .select("id,username,status,guest_name,room,guest_phone,device_limit,speed_kbps,used_at,expires_at,created_at")
      .eq("business_id", businessId)
      .in("status", ["unused", "active"])
      .order("created_at", { ascending: false })
      .limit(1000);
    setRows((data as G[]) ?? []);
    const { data: u } = await (supabase as any).from("voucher_usage").select("voucher_id,bytes_in,bytes_out,devices_online,last_seen_at").eq("business_id", businessId).limit(2000);
    setUsage(Object.fromEntries(((u as U[]) ?? []).map((x) => [x.voucher_id, x])));
    setUpdated(new Date());
    setLoading(false);
  }, [businessId]);

  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const groups = useMemo(() => {
    const now = Date.now();
    const live = rows.filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now);
    const hasReport = Object.keys(usage).length > 0;
    const online = (r: G) => !!usage[r.id]?.last_seen_at && now - new Date(usage[r.id].last_seen_at!).getTime() < LIVE_MS;
    return {
      connected: live.filter((r) => (hasReport ? online(r) : r.status === "active")),
      waiting: live.filter((r) => r.status === "unused" || (hasReport && r.status === "active" && !online(r))),
      ending: live.filter((r) => r.expires_at && new Date(r.expires_at).getTime() - now <= DAY)
        .sort((a, b) => new Date(a.expires_at!).getTime() - new Date(b.expires_at!).getTime()),
    };
  }, [rows, usage]);

  const needle = q.trim().toLowerCase();
  const shown = groups[tab].filter((r) => !needle || [r.username, r.guest_name, r.room, r.guest_phone].some((x) => x && x.toLowerCase().includes(needle)));

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-[1400px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold">Active sessions</h1>
            <p className="text-sm text-muted-foreground">Guests whose Wi-Fi login is live right now.</p>
          </div>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Wifi, label: "Connected", value: groups.connected.length },
            { icon: Hourglass, label: "Not connected yet", value: groups.waiting.length },
            { icon: Clock, label: "Ending in 24 hours", value: groups.ending.length },
          ].map((k) => (
            <Card key={k.label} className="p-5 bg-card-grad border-border flex items-center gap-4">
              <div className="h-10 w-10 rounded-xl grid place-items-center bg-emerald-grad"><k.icon className="h-5 w-5 text-background" /></div>
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{k.label}</p>
                <p className="font-display text-2xl font-bold">{loading ? "–" : k.value}</p>
              </div>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-border p-1 bg-card" role="tablist" aria-label="Session groups">
            {TABS.map((t) => (
              <Button key={t.id} size="sm" role="tab" aria-selected={tab === t.id} variant={tab === t.id ? "default" : "ghost"} onClick={() => setTab(t.id)}>
                {t.label}
              </Button>
            ))}
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guest, room or phone" className="pl-9" aria-label="Search sessions" />
          </div>
        </div>

        {!loading && shown.length === 0 ? (
          <Card className="p-12 bg-card-grad text-center">
            <Activity className="h-10 w-10 mx-auto text-secondary mb-3" />
            <h3 className="font-display font-semibold text-lg">{needle ? "No matches" : rows.length === 0 ? "No guests yet" : "Nothing here right now"}</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
              {needle ? "Try a different search." : rows.length === 0 ? "Register a guest and their login will appear here." : "Guests move here as they connect or get close to checkout."}
            </p>
            {rows.length === 0 && !needle && <Button asChild className="mt-4"><Link to="/dashboard/vouchers"><UserPlus className="h-4 w-4" />Register a guest</Link></Button>}
          </Card>
        ) : (
          <Card className="bg-card-grad overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guest</TableHead><TableHead>Phone</TableHead><TableHead>Devices</TableHead><TableHead>Data used</TableHead><TableHead>Speed</TableHead>
                  <TableHead>{tab === "connected" ? "Connected since" : "Registered"}</TableHead><TableHead>Time left</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.guest_name || r.username}</div>
                      <div className="text-xs text-muted-foreground">{r.room ? `Room ${r.room} · ` : ""}<span className="font-mono">{r.username}</span></div>
                    </TableCell>
                    <TableCell className="text-sm">{r.guest_phone ? `+${r.guest_phone}` : "–"}</TableCell>
                    <TableCell>{usage[r.id] && tab === "connected" ? `${usage[r.id].devices_online ?? 1} of ${r.device_limit ?? 1}` : (r.device_limit ?? 1)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{usage[r.id] ? fmtBytes(Number(usage[r.id].bytes_in) + Number(usage[r.id].bytes_out)) : "–"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{speed(r.speed_kbps)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{format(new Date(tab === "connected" && r.used_at ? r.used_at : r.created_at), "d MMM, HH:mm")}</TableCell>
                    <TableCell>
                      {r.expires_at ? (
                        <Badge variant="secondary" className={new Date(r.expires_at).getTime() - Date.now() <= DAY ? "bg-warning/15 text-warning" : ""}>
                          {formatDistanceToNowStrict(new Date(r.expires_at))}
                        </Badge>
                      ) : "–"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}

        <p className="text-xs text-muted-foreground">
          {updated ? `Updated ${format(updated, "HH:mm")}. ` : ""}Live device counts and data use come from your router every minute.
        </p>
      </div>
    </DashboardLayout>
  );
}
