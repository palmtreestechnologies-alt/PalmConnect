-- Router usage reporting: which guests are connected, on how many devices, and how much data they used.
-- Kept in its own table so the per-minute updates never touch vouchers (its trigger would re-send every guest to the router).

CREATE TABLE IF NOT EXISTS public.voucher_usage (
  voucher_id UUID PRIMARY KEY REFERENCES public.vouchers(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  bytes_in BIGINT NOT NULL DEFAULT 0,
  bytes_out BIGINT NOT NULL DEFAULT 0,
  devices_online INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS voucher_usage_business ON public.voucher_usage (business_id, last_seen_at DESC);
ALTER TABLE public.voucher_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voucher_usage FROM anon, authenticated;
GRANT SELECT ON public.voucher_usage TO authenticated;
CREATE POLICY "Biz sees own voucher usage" ON public.voucher_usage FOR SELECT TO authenticated
  USING (business_id = public.get_user_business_id(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

-- The router reports its active hotspot sessions: [{"u":"user","bi":123,"bo":456}, ...] (one entry per device).
CREATE OR REPLACE FUNCTION public.agent_usage(_router_id uuid, _key text, _rows jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT id, business_id INTO r FROM public.routers
   WHERE id = _router_id AND connection_mode = 'agent' AND agent_key_hash = encode(sha256(convert_to(_key, 'UTF8')), 'hex');
  IF NOT FOUND THEN RETURN false; END IF;
  IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) > 400 THEN RETURN false; END IF;

  -- First time a guest connects: mark the login active (changes the row once, so the router hears about it once).
  UPDATE public.vouchers v SET status = 'active', used_at = COALESCE(v.used_at, now())
   WHERE v.business_id = r.business_id AND v.status = 'unused' AND v.username IN (SELECT t.u FROM jsonb_to_recordset(_rows) AS t(u text) WHERE t.u ~ '^[A-Za-z0-9_.-]{3,32}$');

  INSERT INTO public.voucher_usage (voucher_id, business_id, bytes_in, bytes_out, devices_online, last_seen_at)
  SELECT v.id, r.business_id, GREATEST(x.bi, 0), GREATEST(x.bo, 0), x.n, now()
    FROM (SELECT t.u, max(t.bi) AS bi, max(t.bo) AS bo, count(*)::int AS n
            FROM jsonb_to_recordset(_rows) AS t(u text, bi bigint, bo bigint)
           WHERE t.u ~ '^[A-Za-z0-9_.-]{3,32}$' GROUP BY t.u) x
    JOIN public.vouchers v ON v.business_id = r.business_id AND v.username = x.u
  ON CONFLICT (voucher_id) DO UPDATE SET
    bytes_in = GREATEST(public.voucher_usage.bytes_in, EXCLUDED.bytes_in),
    bytes_out = GREATEST(public.voucher_usage.bytes_out, EXCLUDED.bytes_out),
    devices_online = EXCLUDED.devices_online, last_seen_at = now();
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.agent_usage(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_usage(uuid, text, jsonb) TO service_role;

-- Busiest hours online, from the router heartbeats already stored every minute. Runs as the caller, so RLS limits it to their business.
CREATE OR REPLACE FUNCTION public.usage_by_hour(_days int DEFAULT 30, _tz text DEFAULT 'Africa/Nairobi')
RETURNS TABLE (hour int, avg_devices numeric, peak_devices int)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT h, round(sum(a), 1), max(m)::int FROM (
    SELECT router_id, extract(hour FROM recorded_at AT TIME ZONE _tz)::int AS h, avg(active_users) AS a, max(active_users) AS m
      FROM public.router_health
     WHERE recorded_at > now() - make_interval(days => LEAST(GREATEST(_days, 1), 90)) AND active_users IS NOT NULL
     GROUP BY 1, 2
  ) q GROUP BY h ORDER BY h;
$$;
GRANT EXECUTE ON FUNCTION public.usage_by_hour(int, text) TO authenticated;
