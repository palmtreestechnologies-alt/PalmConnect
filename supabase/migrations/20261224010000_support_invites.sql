-- Invite links for the support team. Created by a super admin; single use; expire after 7 days.
CREATE TABLE IF NOT EXISTS public.support_invites (
  token text PRIMARY KEY,
  email text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  used_at timestamptz,
  used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.support_invites ENABLE ROW LEVEL SECURITY; -- no policies: reachable only through the functions below

CREATE OR REPLACE FUNCTION public.admin_create_support_invite(_email text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO public.support_invites (token, email, created_by) VALUES (t, NULLIF(lower(trim(coalesce(_email, ''))), ''), auth.uid());
  RETURN t;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_list_support_invites()
RETURNS TABLE (token text, email text, created_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY SELECT i.token, i.email, i.created_at, i.expires_at FROM public.support_invites i
   WHERE i.used_at IS NULL AND i.expires_at > now() ORDER BY i.created_at DESC;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_revoke_support_invite(_token text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'not allowed'; END IF;
  DELETE FROM public.support_invites WHERE token = _token AND used_at IS NULL;
END; $$;

-- Signed-in person opens the link: returns 'ok', 'invalid' or 'wrong_email'.
CREATE OR REPLACE FUNCTION public.support_accept_invite(_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i record; me text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN 'invalid'; END IF;
  SELECT * INTO i FROM public.support_invites WHERE token = _token AND used_at IS NULL AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN 'invalid'; END IF;
  IF i.email IS NOT NULL THEN
    SELECT lower(email) INTO me FROM public.profiles WHERE id = auth.uid();
    IF me IS DISTINCT FROM i.email THEN RETURN 'wrong_email'; END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'support' AND business_id IS NULL) THEN
    INSERT INTO public.user_roles (user_id, role, business_id) VALUES (auth.uid(), 'support', NULL);
  END IF;
  UPDATE public.support_invites SET used_at = now(), used_by = auth.uid() WHERE token = _token;
  RETURN 'ok';
END; $$;

REVOKE ALL ON FUNCTION public.admin_create_support_invite(text), public.admin_list_support_invites(), public.admin_revoke_support_invite(text), public.support_accept_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_support_invite(text), public.admin_list_support_invites(), public.admin_revoke_support_invite(text), public.support_accept_invite(text) TO authenticated;
