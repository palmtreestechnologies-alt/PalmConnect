import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LifeBuoy, Search, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Row = { id: string; name: string; type: string | null; email: string | null; phone: string | null; created_at: string; plan: string | null; sub_status: string | null; trial_end: string | null; routers: number; routers_online: number };

export default function Support() {
  const { supportSession } = useAuth();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      const { data, error } = await (supabase as any).rpc("support_search", { _q: q.trim() });
      if (error) toast.error(error.message);
      setRows((data as Row[]) ?? []);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function open(r: Row) {
    setOpening(r.id);
    const { error } = await (supabase as any).rpc("support_start", { _business_id: r.id, _reason: "Customer support" });
    setOpening(null);
    if (error) return toast.error(error.message);
    window.location.assign("/dashboard");
  }

  return (
    <DashboardLayout>
      <div className="max-w-[1100px] mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold flex items-center gap-2"><LifeBuoy className="h-6 w-6 text-secondary" />Support</h1>
          <p className="text-sm text-muted-foreground">Pick a customer and press Open. You land in their dashboard with the same screens they have, and an amber bar on top with End session. Sessions last 2 hours and every change is recorded in their audit log.</p>
        </div>

        {supportSession && (
          <Card className="p-4 bg-card-grad flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm">You have an open session in <b>{supportSession.business_name}</b> ({supportSession.reason}).</p>
            <Button onClick={() => window.location.assign("/dashboard")}>Continue</Button>
          </Card>
        )}

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by business name, email or phone" className="pl-9" aria-label="Search customers" />
        </div>

        <Card className="bg-card-grad overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business</TableHead><TableHead>Contact</TableHead><TableHead>Plan</TableHead><TableHead>Routers</TableHead><TableHead className="text-right"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={5} className="py-10 text-center"><Loader2 className="h-5 w-5 animate-spin inline text-muted-foreground" /></TableCell></TableRow>}
              {!loading && rows.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">No customers match that search.</TableCell></TableRow>}
              {!loading && rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground">Joined {format(new Date(r.created_at), "d MMM yyyy")}</div>
                  </TableCell>
                  <TableCell className="text-sm">
                    <div>{r.email ?? "–"}</div>
                    <div className="text-xs text-muted-foreground">{r.phone ?? ""}</div>
                  </TableCell>
                  <TableCell className="text-sm">
                    <div>{r.plan ?? "–"}</div>
                    {r.sub_status && <Badge variant="outline" className="capitalize mt-0.5">{r.sub_status}</Badge>}
                  </TableCell>
                  <TableCell className="text-sm">
                    {r.routers === 0 ? <span className="text-muted-foreground">None yet</span> : (
                      <span className={r.routers_online < r.routers ? "text-amber-600 font-medium" : ""}>{r.routers_online} of {r.routers} online</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right"><Button size="sm" onClick={() => open(r)} disabled={opening !== null}>{opening === r.id && <Loader2 className="h-4 w-4 animate-spin" />} Open</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>

    </DashboardLayout>
  );
}
