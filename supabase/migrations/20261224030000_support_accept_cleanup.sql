-- Google signups can't carry the invite token, so a business is auto-created. When the invite is accepted,
-- drop that business if it is still untouched (never onboarded, only this user, no routers or vouchers).
CREATE OR REPLACE FUNCTION public.support_accept_invite(_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i record; me text; bid uuid;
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

  SELECT p.business_id INTO bid FROM public.profiles p WHERE p.id = auth.uid();
  IF bid IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = bid AND b.onboarded_at IS NULL AND b.created_at > now() - interval '1 day')
     AND (SELECT count(*) FROM public.profiles WHERE business_id = bid) = 1
     AND NOT EXISTS (SELECT 1 FROM public.routers WHERE business_id = bid)
     AND NOT EXISTS (SELECT 1 FROM public.vouchers WHERE business_id = bid) THEN
    BEGIN
      UPDATE public.profiles SET business_id = NULL WHERE id = auth.uid();
      DELETE FROM public.user_roles WHERE user_id = auth.uid() AND business_id = bid;
      DELETE FROM public.businesses WHERE id = bid;
    EXCEPTION WHEN OTHERS THEN
      NULL; -- leave it in place if anything references it
    END;
  END IF;

  UPDATE public.support_invites SET used_at = now(), used_by = auth.uid() WHERE token = _token;
  RETURN 'ok';
END; $$;
