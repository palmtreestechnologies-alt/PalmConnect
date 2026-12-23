import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import { buildSetupScript, formatPull, parseUptime } from "../_shared/routerscript.ts";
import { buildLoginHtml, buildStatusHtml } from "../_shared/portal.ts";

// Public endpoints called by the MikroTik itself (no browser JWT): auth is the one-time token or the router's agent key.
//   GET /router-agent/setup/<token>        -> RouterOS script (also accepts ?t=<token>) (consumes the token, issues the agent key)
//   GET /router-agent/sync?id=..&c=..      -> header X-Agent-Key; ack + health in, changes out (text)
//   GET /router-agent/portal?id=..&f=login|status -> header X-Agent-Key; the branded guest page (HTML) for that router's business
//   GET /router-agent/usage?id=..&d=..     -> header X-Agent-Key; connected guests and their data use in

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const failScript = (msg: string) =>
  text(`:log error "Palm Connect: ${msg}"\n:put "Palm Connect: ${msg}"\n:error "${msg}"\n`);

const intOrNull = (v: string | null) => (v !== null && /^\d{1,12}$/.test(v) ? Number(v) : null);

Deno.serve(async (req) => {
  if (req.method !== "GET") return text("method not allowed", 405);
  const url = new URL(req.url);
  const parts = url.pathname.replace(/\/+$/, "").split("/");
  // The token goes in the path (/setup/<token>) because typing "?" in a RouterOS terminal opens its help instead.
  const pathToken = parts.length >= 2 && parts[parts.length - 2] === "setup" ? parts[parts.length - 1] : null;
  const route = pathToken !== null ? "setup" : parts.pop();
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const baseUrl = `${Deno.env.get("SUPABASE_URL")!.replace(/\/$/, "")}/functions/v1/router-agent`;

  if (route === "setup") {
    const token = pathToken ?? url.searchParams.get("t") ?? "";
    const { data, error } = await supabase.rpc("consume_provisioning_token", { _token: token });
    if (error) { console.error("consume failed", error.message); return failScript("setup is unavailable, try again shortly"); }
    if (!data) return failScript("this setup command has expired or was already used. Create a new one in your dashboard");
    try {
      return text(buildSetupScript({
        baseUrl, routerId: data.router_id, agentKey: data.key, routerName: data.name,
        iface: data.interface, cidr: data.cidr, ssid: data.ssid,
      }));
    } catch (e) {
      console.error("script build failed", (e as Error).message);
      return failScript("this router's settings are invalid. Edit the router in your dashboard and create a new command");
    }
  }

  if (route === "sync") {
    const id = url.searchParams.get("id") ?? "";
    const key = req.headers.get("x-agent-key") ?? "";
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(key)) return text("unauthorized", 401);
    const q = url.searchParams;
    const health = {
      cpu: intOrNull(q.get("cpu")), tm: intOrNull(q.get("tm")), fm: intOrNull(q.get("fm")),
      up: parseUptime(q.get("up") ?? ""), au: intOrNull(q.get("au")),
      ver: (q.get("ver") ?? "").replace(/[^0-9A-Za-z.\-]/g, "").slice(0, 20),
      bd: (q.get("bd") ?? "").replace(/[^0-9A-Za-z.\-]/g, "").slice(0, 40),
    };
    const { data: acked, error: ackErr } = await supabase.rpc("agent_ack", {
      _router_id: id, _key: key, _seq: intOrNull(q.get("c")) ?? 0, _health: health,
    });
    if (ackErr) { console.error("ack failed", ackErr.message); return text("error", 500); }
    if (!acked) return text("unauthorized", 401);
    const { data: pull, error: pullErr } = await supabase.rpc("agent_pull", { _router_id: id, _key: key });
    if (pullErr || !pull) { console.error("pull failed", pullErr?.message); return text("error", 500); }
    return text(formatPull(pull));
  }

  if (route === "usage") {
    const id = url.searchParams.get("id") ?? "";
    const key = req.headers.get("x-agent-key") ?? "";
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(key)) return text("unauthorized", 401);
    // d = "user:bytesIn:bytesOut,user:bytesIn:bytesOut,..." one entry per connected device
    const rows: { u: string; bi: number; bo: number }[] = [];
    for (const part of (url.searchParams.get("d") ?? "").split(",").slice(0, 400)) {
      const m = /^([A-Za-z0-9_.-]{3,32}):(\d{1,15}):(\d{1,15})$/.exec(part);
      if (m) rows.push({ u: m[1], bi: Number(m[2]), bo: Number(m[3]) });
    }
    if (rows.length === 0) return text("ok");
    const { data: ok, error } = await supabase.rpc("agent_usage", { _router_id: id, _key: key, _rows: rows });
    if (error) { console.error("usage failed", error.message); return text("error", 500); }
    return ok ? text("ok") : text("unauthorized", 401);
  }

  if (route === "portal") {
    const id = url.searchParams.get("id") ?? "";
    const key = req.headers.get("x-agent-key") ?? "";
    const file = url.searchParams.get("f") === "status" ? "status" : "login";
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(key)) return text("unauthorized", 401);
    const { data, error } = await supabase.rpc("agent_portal", { _router_id: id, _key: key });
    if (error) { console.error("portal failed", error.message); return text("error", 500); }
    if (!data) return text("unauthorized", 401);
    // The guest cannot reach the internet before login, so the logo travels inside the page.
    let logo: string | null = null;
    if (typeof data.logo === "string" && /^https:\/\//.test(data.logo)) {
      try {
        const r = await fetch(data.logo, { signal: AbortSignal.timeout(4000) });
        const type = (r.headers.get("content-type") ?? "").split(";")[0].trim();
        const buf = new Uint8Array(await r.arrayBuffer());
        if (r.ok && /^image\/(png|jpeg|webp|gif)$/.test(type) && buf.length > 0 && buf.length <= 90_000) {
          let bin = ""; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
          logo = `data:${type};base64,${btoa(bin)}`;
        }
      } catch (_) { /* no logo: the page shows the business initial */ }
    }
    const biz = {
      name: String(data.name ?? "Wi-Fi").slice(0, 80), logo, color: String(data.color ?? ""), welcome: data.welcome ?? null,
      terms: data.terms ?? null, redirect: data.redirect ?? null, template: String(data.template ?? ""),
      language: String(data.language ?? "en"), supportPhone: data.supportPhone ?? null,
    };
    const html = file === "status" ? buildStatusHtml(biz, "router") : buildLoginHtml(biz, "router");
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }

  return text("not found", 404);
});
