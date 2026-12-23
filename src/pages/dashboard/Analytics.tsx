import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Users, UserCheck, Repeat, CalendarClock, MessageSquare, Router as RouterIcon, UserPlus, Smartphone, Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, startOfDay, subDays, differenceInHours } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type V = {
  id: string; status: string; created_at: string; expires_at: string | null; used_at: string | null;
  guest_phone: string | null; package_id: string | null; room: string | null; speed_kbps: number | null;
};
type Sms = { status: string; created_at: string };
type R = { id: string; status: string | null; last_seen_at: string | null };

type Usage = { voucher_id: string; bytes_in: number; bytes_out: number; devices_online: number | null; last_seen_at: string | null };
type Busy = { hour: number; avg_devices: number; peak_devices: number };
const LIVE_MS = 3 * 60 * 1000;
const fmtBytes = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} B`;

const RANGES = [7, 30, 90] as const;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const AXIS = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };

function Kpi({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string | number; hint?: string }) {
  return (
    <Card className="p-5 bg-card-grad shadow-card border-border">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="font-display text-3xl font-bold mt-2">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
        </div>
        <div className="h-10 w-10 rounded-xl grid place-items-center bg-emerald-grad"><Icon className="h-5 w-5 text-background" /></div>
      </div>
    </Card>
  );
}

function ChartCard({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5 bg-card-grad border-border">
      <h3 className="font-display font-semibold">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground mb-3">{hint}</p>}
      <div className="h-56 mt-2">{children}</div>
    </Card>
  );
}

function Bars({ data, xKey = "label" }: { data: { label: string; value: number }[]; xKey?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
          contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
          formatter={(v: number) => [v, "Guests"]}
        />
        <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Breakdown({ rows, total }: { rows: { label: string; value: number }[]; total: number }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing to show yet.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-sm mb-1">
            <span className="truncate pr-2">{r.label}</span>
            <span className="text-muted-foreground tabular-nums">{r.value} · {total ? Math.round((r.value / total) * 100) : 0}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary" style={{ width: `${total ? (r.value / total) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Analytics() {
  const { businessId } = useAuth();
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [loading, setLoading] = useState(true);
  const [vouchers, setVouchers] = useState<V[]>([]);
  const [sms, setSms] = useState<Sms[]>([]);
  const [routers, setRouters] = useState<R[]>([]);
  const [pkgNames, setPkgNames] = useState<Record<string, string>>({});
  const [usage, setUsage] = useState<Usage[]>([]);
  const [busy, setBusy] = useState<Busy[]>([]);

  useEffect(() => {
    if (!businessId) return;
    setLoading(true);
    // Fetch 180 days so "returning guest" can look further back than the chosen range.
    const since = subDays(new Date(), 180).toISOString();
    (async () => {
      const [v, s, r, p, u, b] = await Promise.all([
        supabase.from("vouchers")
          .select("id,status,created_at,expires_at,used_at,guest_phone,package_id,room,speed_kbps")
          .eq("business_id", businessId).gte("created_at", since)
          .order("created_at", { ascending: false }).limit(5000),
        (supabase as any).from("sms_log").select("status,created_at").eq("business_id", businessId).gte("created_at", since).limit(5000),
        supabase.from("routers").select("id,status,last_seen_at").eq("business_id", businessId),
        supabase.from("packages").select("id,name").eq("business_id", businessId),
        (supabase as any).from("voucher_usage").select("voucher_id,bytes_in,bytes_out,devices_online,last_seen_at").eq("business_id", businessId).limit(5000),
        (supabase as any).rpc("usage_by_hour", { _days: 30 }),
      ]);
      setUsage((u.data as Usage[]) ?? []);
      setBusy((b.data as Busy[]) ?? []);
      setVouchers((v.data as V[]) ?? []);
      setSms((s.data as Sms[]) ?? []);
      setRouters((r.data as R[]) ?? []);
      setPkgNames(Object.fromEntries(((p.data as any[]) ?? []).map((x) => [x.id, x.name])));
      setLoading(false);
    })();
  }, [businessId]);

  const live = useMemo(() => {
    const now = Date.now();
    const on = usage.filter((u) => u.last_seen_at && now - new Date(u.last_seen_at).getTime() < LIVE_MS);
    const bytes = usage.reduce((a, u) => a + Number(u.bytes_in) + Number(u.bytes_out), 0);
    const hours = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: 0 }));
    busy.forEach((b) => { if (b.hour >= 0 && b.hour < 24) hours[b.hour].value = Math.round(Number(b.avg_devices) * 10) / 10; });
    return {
      devices: on.reduce((a, u) => a + (u.devices_online ?? 1), 0),
      guests: on.length, bytes, hours,
      hasUsage: usage.length > 0, hasBusy: busy.some((b) => Number(b.avg_devices) > 0),
    };
  }, [usage, busy]);

  const m = useMemo(() => {
    const now = new Date();
    const from = startOfDay(subDays(now, range - 1));
    const inRange = vouchers.filter((v) => new Date(v.created_at) >= from);

    // Guests per day
    const perDay = new Map<string, number>();
    for (let i = 0; i < range; i++) perDay.set(format(subDays(now, range - 1 - i), "yyyy-MM-dd"), 0);
    inRange.forEach((v) => {
      const k = format(new Date(v.created_at), "yyyy-MM-dd");
      if (perDay.has(k)) perDay.set(k, (perDay.get(k) ?? 0) + 1);
    });
    const daily = [...perDay.entries()].map(([k, value]) => ({ label: format(new Date(k), range > 30 ? "d MMM" : "EEE d"), value }));

    // Check-in patterns
    const dow = DAYS.map((label) => ({ label, value: 0 }));
    const hours = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: 0 }));
    inRange.forEach((v) => {
      const d = new Date(v.created_at);
      dow[d.getDay()].value++;
      hours[d.getHours()].value++;
    });
    const busiestDay = [...dow].sort((a, b) => b.value - a.value)[0];

    // Active now: connected or not yet expired and already used
    const activeNow = vouchers.filter((v) => v.status === "active" && (!v.expires_at || new Date(v.expires_at) > now)).length;

    // Returning guests: same phone number registered on 2+ separate stays (last 180 days)
    const byPhone = new Map<string, number>();
    vouchers.forEach((v) => { if (v.guest_phone) byPhone.set(v.guest_phone, (byPhone.get(v.guest_phone) ?? 0) + 1); });
    const rangePhones = new Set(inRange.map((v) => v.guest_phone).filter(Boolean) as string[]);
    const returning = [...rangePhones].filter((p) => (byPhone.get(p) ?? 0) > 1).length;
    const returningPct = rangePhones.size ? Math.round((returning / rangePhones.size) * 100) : 0;

    // Average stay length (days) from login creation to expiry
    const stays = inRange.filter((v) => v.expires_at).map((v) => differenceInHours(new Date(v.expires_at!), new Date(v.created_at)) / 24);
    const avgStay = stays.length ? stays.reduce((a, b) => a + b, 0) / stays.length : 0;
    const buckets = [
      { label: "1 day or less", test: (d: number) => d <= 1 },
      { label: "2–3 days", test: (d: number) => d > 1 && d <= 3 },
      { label: "4–7 days", test: (d: number) => d > 3 && d <= 7 },
      { label: "Over a week", test: (d: number) => d > 7 },
    ].map((b) => ({ label: b.label, value: stays.filter(b.test).length })).filter((b) => b.value > 0);

    // Plan mix
    const mix = new Map<string, number>();
    inRange.forEach((v) => {
      const name = v.package_id ? (pkgNames[v.package_id] ?? "Plan") : v.speed_kbps ? `${v.speed_kbps >= 1024 ? +(v.speed_kbps / 1024).toFixed(1) + " Mbps" : v.speed_kbps + " kbps"}` : "Standard";
      mix.set(name, (mix.get(name) ?? 0) + 1);
    });
    const planMix = [...mix.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6);

    // Status mix
    const st = new Map<string, number>();
    inRange.forEach((v) => st.set(v.status, (st.get(v.status) ?? 0) + 1));
    const statusMix = [...st.entries()].map(([label, value]) => ({ label: label[0].toUpperCase() + label.slice(1), value })).sort((a, b) => b.value - a.value);

    // Guests who actually connected
    const connected = inRange.filter((v) => v.used_at).length;
    const connectRate = inRange.length ? Math.round((connected / inRange.length) * 100) : 0;

    // SMS
    const smsIn = sms.filter((s) => new Date(s.created_at) >= from);
    const smsOk = smsIn.filter((s) => ["sent", "success", "delivered"].includes(s.status?.toLowerCase())).length;

    const online = routers.filter((r) => r.status === "online" && r.last_seen_at && Date.now() - new Date(r.last_seen_at).getTime() < 600000).length;

    return { total: inRange.length, daily, dow, hours, busiestDay, activeNow, returning, returningPct, avgStay, buckets, planMix, statusMix, connected, connectRate, smsTotal: smsIn.length, smsOk, online };
  }, [vouchers, sms, routers, pkgNames, range]);

  const empty = !loading && vouchers.length === 0;

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-[1400px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold">Analytics</h1>
            <p className="text-sm text-muted-foreground">How guests are using your Wi-Fi.</p>
          </div>
          <div className="inline-flex rounded-lg border border-border p-1 bg-card" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <Button key={r} size="sm" variant={range === r ? "default" : "ghost"} onClick={() => setRange(r)} aria-pressed={range === r}>
                {r} days
              </Button>
            ))}
          </div>
        </div>

        {empty ? (
          <Card className="p-12 bg-card-grad text-center">
            <UserPlus className="h-10 w-10 mx-auto text-secondary mb-3" />
            <h3 className="font-display font-semibold text-lg">No guests yet</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">Register your first guest and their stay will start showing up here.</p>
            <Button asChild className="mt-4"><Link to="/dashboard/vouchers">Register a guest</Link></Button>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              <Kpi icon={Users} label="Guests registered" value={loading ? "–" : m.total} hint={`Last ${range} days`} />
              <Kpi icon={UserCheck} label="Active now" value={loading ? "–" : m.activeNow} hint={loading ? undefined : `${m.connectRate}% of guests have connected`} />
              <Kpi icon={Repeat} label="Returning guests" value={loading ? "–" : `${m.returningPct}%`} hint={loading ? undefined : `${m.returning} came back (matched by phone)`} />
              <Kpi icon={CalendarClock} label="Average stay" value={loading ? "–" : m.avgStay ? `${m.avgStay.toFixed(1)} days` : "–"} hint={m.busiestDay?.value ? `Busiest check-in day: ${m.busiestDay.label}` : undefined} />
            </div>

            <ChartCard title="Guests registered per day" hint="New guest logins created at the front desk.">
              <Bars data={m.daily} />
            </ChartCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard title="Check-ins by day of week" hint="Which days you register the most guests.">
                <Bars data={m.dow} />
              </ChartCard>
              <ChartCard title="Check-ins by hour" hint="When guests are registered during the day.">
                <Bars data={m.hours} />
              </ChartCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="p-5 bg-card-grad border-border">
                <h3 className="font-display font-semibold mb-4">Length of stay</h3>
                <Breakdown rows={m.buckets} total={m.buckets.reduce((a, b) => a + b.value, 0)} />
              </Card>
              <Card className="p-5 bg-card-grad border-border">
                <h3 className="font-display font-semibold mb-4">Plans and speeds</h3>
                <Breakdown rows={m.planMix} total={m.total} />
              </Card>
              <Card className="p-5 bg-card-grad border-border">
                <h3 className="font-display font-semibold mb-4">Login status</h3>
                <Breakdown rows={m.statusMix} total={m.total} />
              </Card>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Kpi icon={MessageSquare} label="SMS sent to guests" value={loading ? "–" : m.smsTotal} hint={m.smsTotal ? `${m.smsOk} delivered successfully` : "Logins sent by SMS show here"} />
              <Kpi icon={RouterIcon} label="Routers online" value={loading ? "–" : `${m.online} of ${routers.length}`} hint={routers.length ? undefined : "Connect your first router"} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Kpi icon={Smartphone} label="Devices online now" value={loading ? "–" : live.hasUsage ? live.devices : "–"} hint={live.hasUsage ? `${live.guests} guest${live.guests === 1 ? "" : "s"} connected` : "Appears once a router reports usage"} />
              <Kpi icon={Download} label="Data used by guests" value={loading ? "–" : live.hasUsage ? fmtBytes(live.bytes) : "–"} hint={live.hasUsage ? "Since each login was created" : "Appears once a router reports usage"} />
            </div>

            <ChartCard title="Busiest hours online" hint="Average devices connected by hour of day, last 30 days.">
              {live.hasBusy ? <Bars data={live.hours} /> : <p className="text-sm text-muted-foreground py-8 text-center">Your routers check in every minute. This fills in as guests connect.</p>}
            </ChartCard>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
