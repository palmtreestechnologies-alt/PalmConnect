-- Staff Wi-Fi accounts reach routers the same way guest logins do: they share the change feed (voucher_agent_seq).
ALTER TABLE public.staff_wifi_access
  ADD COLUMN IF NOT EXISTS agent_seq BIGINT,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
UPDATE public.staff_wifi_access SET agent_seq = nextval('public.voucher_agent_seq') WHERE agent_seq IS NULL;
DROP TRIGGER IF EXISTS trg_staff_agent_seq ON public.staff_wifi_access;
CREATE TRIGGER trg_staff_agent_seq BEFORE INSERT OR UPDATE ON public.staff_wifi_access
  FOR EACH ROW EXECUTE FUNCTION public.bump_voucher_seq();
CREATE INDEX IF NOT EXISTS staff_business_seq ON public.staff_wifi_access (business_id, agent_seq);

CREATE OR REPLACE FUNCTION public.agent_pull(_router_id uuid, _key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; items jsonb; maxseq bigint;
BEGIN
  SELECT id, business_id, acked_seq INTO r FROM public.routers
   WHERE id = _router_id AND connection_mode = 'agent' AND agent_key_hash = encode(sha256(convert_to(_key, 'UTF8')), 'hex');
  IF NOT FOUND THEN RETURN NULL; END IF;

  UPDATE public.vouchers SET status = 'expired'
   WHERE business_id = r.business_id AND status IN ('unused','active') AND expires_at IS NOT NULL AND expires_at < now();

  WITH batch AS (
    SELECT * FROM (
      SELECT v.agent_seq, v.username, v.password,
             COALESCE(v.device_limit, p.device_limit, 1) AS devices,
             COALESCE(v.speed_kbps, p.download_kbps) AS down, COALESCE(v.speed_kbps, p.upload_kbps) AS up, p.data_limit_mb AS mb,
             (v.status IN ('unused','active')) AS is_on
      FROM public.vouchers v LEFT JOIN public.packages p ON p.id = v.package_id
      WHERE v.business_id = r.business_id AND v.agent_seq > r.acked_seq
        AND v.username ~ '^[A-Za-z0-9_.-]{3,32}$' AND v.password ~ '^[A-Za-z0-9]{4,32}$'
        AND (v.status IN ('unused','active') OR v.expires_at IS NULL OR v.expires_at > now() - interval '14 days')
      UNION ALL
      SELECT s.agent_seq, s.username, s.password, 1, NULL::int, NULL::int, NULL::int,
             (s.enabled AND s.removed_at IS NULL)
      FROM public.staff_wifi_access s
      WHERE s.business_id = r.business_id AND s.agent_seq > r.acked_seq
        AND s.username ~ '^[A-Za-z0-9_.-]{3,32}$' AND s.password ~ '^[A-Za-z0-9]{4,32}$'
    ) u ORDER BY agent_seq LIMIT 200
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           's', agent_seq, 'u', username, 'p', password, 'd', LEAST(GREATEST(devices,1),10), 'down', down, 'up', up, 'mb', mb,
           'on', is_on) ORDER BY agent_seq), '[]'::jsonb),
         COALESCE(max(agent_seq), r.acked_seq)
    INTO items, maxseq FROM batch;
  RETURN jsonb_build_object('seq', maxseq, 'items', items);
END; $$;
REVOKE ALL ON FUNCTION public.agent_pull(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_pull(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.agent_ack(_router_id uuid, _key text, _seq bigint, _health jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; cap bigint; mem int;
BEGIN
  SELECT id, business_id INTO r FROM public.routers
   WHERE id = _router_id AND connection_mode = 'agent' AND agent_key_hash = encode(sha256(convert_to(_key, 'UTF8')), 'hex');
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT GREATEST(
           COALESCE((SELECT max(agent_seq) FROM public.vouchers WHERE business_id = r.business_id), 0),
           COALESCE((SELECT max(agent_seq) FROM public.staff_wifi_access WHERE business_id = r.business_id), 0)) INTO cap;
  mem := CASE WHEN COALESCE((_health->>'tm')::bigint, 0) > 0
              THEN round(100.0 * (1 - (COALESCE((_health->>'fm')::bigint, 0))::numeric / (_health->>'tm')::bigint)) END;
  UPDATE public.routers SET
    acked_seq = GREATEST(acked_seq, LEAST(COALESCE(_seq, 0), cap)),
    last_seen_at = now(), status = 'online',
    model = COALESCE(NULLIF(_health->>'bd', ''), model), ros_version = COALESCE(NULLIF(_health->>'ver', ''), ros_version)
  WHERE id = r.id;
  INSERT INTO public.router_health (router_id, business_id, reachable, cpu_load, memory_used_pct, uptime_seconds, firmware, board_name, active_users)
  VALUES (r.id, r.business_id, true, (_health->>'cpu')::int, mem, (_health->>'up')::bigint,
          NULLIF(_health->>'ver', ''), NULLIF(_health->>'bd', ''), (_health->>'au')::int);
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.agent_ack(uuid, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_ack(uuid, text, bigint, jsonb) TO service_role;
