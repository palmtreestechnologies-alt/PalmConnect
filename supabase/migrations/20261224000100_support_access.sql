-- Support team: platform staff who can work inside any customer's account for a limited, recorded session.
-- A support person works "as" the business: the same screens and the same permissions its owner has, for one business at a time.
-- Platform-wide areas (plans, prices, all-business revenue, granting roles) stay with super_admin.

CREATE TABLE IF NOT EXISTS public.support_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  reason text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 hours'),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS support_sessions_active_idx ON public.support_sessions (user_id) WHERE ended_at IS NULL;
ALTER TABLE public.support_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Support reads own sessions" ON public.support_sessions;
CREATE POLICY "Support reads own sessions" ON public.support_sessions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'));

-- Platform staff = a user_roles row with business_id NULL (same rule as super_admin).
CREATE OR REPLACE FUNCTION public.is_platform_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _user_id AND ur.business_id IS NULL AND ur.role IN ('super_admin', 'support'));
$$;

-- The business a staff member is working inside right now (NULL when none or expired).
CREATE OR REPLACE FUNCTION public.acting_support_business(_user_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.business_id FROM public.support_sessions s
   WHERE s.user_id = _user_id AND s.ended_at IS NULL AND s.expires_at > now()
     AND public.is_platform_staff(_user_id)
   ORDER BY s.started_at DESC LIMIT 1;
$$;

-- Everything that already asks "which business is this user in?" now follows the support session.
CREATE OR REPLACE FUNCTION public.get_user_business_id(_user_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.acting_support_business(_user_id), (SELECT p.business_id FROM public.profiles p WHERE p.id = _user_id LIMIT 1));
$$;

-- Role checks: during a session the staff member counts as owner/staff of that one business.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = _user_id AND ur.role = _role
       AND (
         (_role IN ('super_admin', 'support') AND ur.business_id IS NULL)
         OR
         (_role NOT IN ('super_admin', 'support') AND ur.business_id IS NOT NULL
           AND ur.business_id = (SELECT p.business_id FROM public.profiles p WHERE p.id = _user_id))
       )
  ) OR (_role IN ('business_owner', 'staff') AND public.acting_support_business(_user_id) IS NOT NULL);
$$;

REVOKE ALL ON FUNCTION public.is_platform_staff(uuid), public.acting_support_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_staff(uuid), public.acting_support_business(uuid) TO authenticated, service_role;

-- A support person cannot give themselves a standing role inside a customer's business.
CREATE OR REPLACE FUNCTION public.block_support_self_grant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.user_id = auth.uid() AND public.acting_support_business(auth.uid()) IS NOT NULL THEN
    RAISE EXCEPTION 'Support sessions cannot add roles for yourself';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_block_support_self_grant ON public.user_roles;
CREATE TRIGGER trg_block_support_self_grant BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.block_support_self_grant();

-- Every change made during a support session is written to that business's audit log.
CREATE OR REPLACE FUNCTION public.log_support_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE biz uuid; rid uuid; r jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  biz := public.acting_support_business(auth.uid());
  IF biz IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  r := to_jsonb(COALESCE(NEW, OLD));
  BEGIN rid := (r->>'id')::uuid; EXCEPTION WHEN others THEN rid := NULL; END;
  INSERT INTO public.audit_logs (business_id, user_id, action, entity, entity_id, metadata)
  VALUES (biz, auth.uid(), 'support.' || lower(TG_OP), TG_TABLE_NAME, rid, jsonb_build_object('by_support', true));
  RETURN COALESCE(NEW, OLD);
END; $$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
     WHERE c.table_schema = 'public' AND c.column_name = 'business_id'
       AND c.table_name NOT IN ('audit_logs', 'support_sessions', 'voucher_usage', 'router_health', 'sms_log', 'audit_events')
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_support_audit ON public.%I', t);
    EXECUTE format('CREATE TRIGGER trg_support_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_support_write()', t);
  END LOOP;
END $$;
-- businesses has no business_id column: its own id is the business.
DROP TRIGGER IF EXISTS trg_support_audit ON public.businesses;
CREATE TRIGGER trg_support_audit AFTER UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.log_support_write();

-- ===== Console functions =====
CREATE OR REPLACE FUNCTION public.support_search(_q text DEFAULT '')
RETURNS TABLE (id uuid, name text, type text, email text, phone text, created_at timestamptz, plan text, sub_status text, trial_end timestamptz, routers int, routers_online int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_staff(auth.uid()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
  SELECT b.id, b.name::text, b.type::text, b.email::text, b.phone::text, b.created_at,
         (SELECT to_jsonb(p)->>'name' FROM public.subscription_plans p WHERE p.id = s.plan_id),
         s.status, s.current_period_end,
         (SELECT count(*)::int FROM public.routers r WHERE r.business_id = b.id),
         (SELECT count(*)::int FROM public.routers r WHERE r.business_id = b.id AND r.status = 'online' AND r.last_seen_at > now() - interval '10 minutes')
    FROM public.businesses b LEFT JOIN public.subscriptions s ON s.business_id = b.id
   WHERE _q = '' OR b.name ILIKE '%' || _q || '%' OR b.email ILIKE '%' || _q || '%' OR b.phone ILIKE '%' || _q || '%'
   ORDER BY b.created_at DESC LIMIT 50;
END; $$;

CREATE OR REPLACE FUNCTION public.support_start(_business_id uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF NOT public.is_platform_staff(auth.uid()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF length(trim(coalesce(_reason, ''))) < 3 THEN RAISE EXCEPTION 'Add a short reason for the session'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.businesses WHERE id = _business_id) THEN RAISE EXCEPTION 'business not found'; END IF;
  UPDATE public.support_sessions SET ended_at = now() WHERE user_id = auth.uid() AND ended_at IS NULL;
  INSERT INTO public.support_sessions (user_id, business_id, reason) VALUES (auth.uid(), _business_id, left(trim(_reason), 300)) RETURNING id INTO sid;
  INSERT INTO public.audit_logs (business_id, user_id, action, entity, entity_id, metadata)
  VALUES (_business_id, auth.uid(), 'support.session_started', 'support_sessions', sid, jsonb_build_object('reason', left(trim(_reason), 300), 'by_support', true));
  RETURN sid;
END; $$;

CREATE OR REPLACE FUNCTION public.support_end()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  FOR s IN UPDATE public.support_sessions SET ended_at = now() WHERE user_id = auth.uid() AND ended_at IS NULL RETURNING id, business_id LOOP
    INSERT INTO public.audit_logs (business_id, user_id, action, entity, entity_id, metadata)
    VALUES (s.business_id, auth.uid(), 'support.session_ended', 'support_sessions', s.id, jsonb_build_object('by_support', true));
  END LOOP;
END; $$;

CREATE OR REPLACE FUNCTION public.support_current()
RETURNS TABLE (session_id uuid, business_id uuid, business_name text, reason text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.business_id, b.name::text, s.reason, s.expires_at
    FROM public.support_sessions s JOIN public.businesses b ON b.id = s.business_id
   WHERE s.user_id = auth.uid() AND s.ended_at IS NULL AND s.expires_at > now() AND public.is_platform_staff(auth.uid())
   ORDER BY s.started_at DESC LIMIT 1;
$$;

-- Super admin only: who is on the support team.
CREATE OR REPLACE FUNCTION public.admin_list_support()
RETURNS TABLE (user_id uuid, email text, full_name text, since timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY SELECT ur.user_id, p.email::text, p.full_name::text, ur.created_at
    FROM public.user_roles ur LEFT JOIN public.profiles p ON p.id = ur.user_id
   WHERE ur.role = 'support' AND ur.business_id IS NULL ORDER BY ur.created_at;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_support(_email text, _on boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT id INTO uid FROM public.profiles WHERE lower(email) = lower(trim(_email)) LIMIT 1;
  IF uid IS NULL THEN RETURN 'No account with that email yet. Ask them to sign up first.'; END IF;
  IF _on THEN
    IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = uid AND role = 'support' AND business_id IS NULL) THEN
      INSERT INTO public.user_roles (user_id, role, business_id) VALUES (uid, 'support', NULL);
    END IF;
    RETURN 'added';
  ELSE
    UPDATE public.support_sessions SET ended_at = now() WHERE user_id = uid AND ended_at IS NULL;
    DELETE FROM public.user_roles WHERE user_id = uid AND role = 'support' AND business_id IS NULL;
    RETURN 'removed';
  END IF;
END; $$;

REVOKE ALL ON FUNCTION public.support_search(text), public.support_start(uuid, text), public.support_end(), public.support_current(), public.admin_list_support(), public.admin_set_support(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_search(text), public.support_start(uuid, text), public.support_end(), public.support_current(), public.admin_list_support(), public.admin_set_support(text, boolean) TO authenticated;
