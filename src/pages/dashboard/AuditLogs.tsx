import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollText, Search, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Log = { id: string; action: string; entity: string | null; entity_id: string | null; metadata: Record<string, unknown> | null; created_at: string };
const PAGE = 50;

const pretty = (s: string) => s.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function detail(l: Log) {
  const m = l.metadata ?? {};
  const bits = Object.entries(m)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .slice(0, 3)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`);
  return bits.join(" · ") || (l.entity ? pretty(l.entity) : "–");
}

export default function AuditLogs() {
  const { businessId } = useAuth();
  const [rows, setRows] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");

  const load = useCallback(async (offset: number) => {
    if (!businessId) return;
    setLoading(true);
    const { data } = await supabase
      .from("audit_logs")
      .select("id,action,entity,entity_id,metadata,created_at")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE - 1);
    const batch = (data as Log[]) ?? [];
    setRows((prev) => (offset === 0 ? batch : [...prev, ...batch]));
    setMore(batch.length === PAGE);
    setLoading(false);
  }, [businessId]);

  useEffect(() => { load(0); }, [load]);

  const needle = q.trim().toLowerCase();
  const shown = useMemo(
    () => rows.filter((l) => !needle || `${l.action} ${l.entity ?? ""} ${detail(l)}`.toLowerCase().includes(needle)),
    [rows, needle],
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-[1400px] mx-auto">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">Audit logs</h1>
          <p className="text-sm text-muted-foreground">A record of what was changed in your account and when.</p>
        </div>

        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search actions" className="pl-9" aria-label="Search audit logs" />
        </div>

        {!loading && shown.length === 0 ? (
          <Card className="p-12 bg-card-grad text-center">
            <ScrollText className="h-10 w-10 mx-auto text-secondary mb-3" />
            <h3 className="font-display font-semibold text-lg">{rows.length ? "No matches" : "Nothing recorded yet"}</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
              {rows.length ? "Try a different search." : "Changes such as disconnecting a guest or updating settings will be listed here."}
            </p>
          </Card>
        ) : (
          <Card className="bg-card-grad overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow><TableHead>When</TableHead><TableHead>Action</TableHead><TableHead>Details</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{format(new Date(l.created_at), "d MMM yyyy, HH:mm")}</TableCell>
                    <TableCell><Badge variant="secondary">{pretty(l.action)}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{detail(l)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}

        {loading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" /></div>}
        {!loading && more && !needle && (
          <div className="flex justify-center"><Button variant="outline" onClick={() => load(rows.length)}>Load more</Button></div>
        )}
      </div>
    </DashboardLayout>
  );
}
