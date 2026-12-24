-- During a support session, platform staff can fix things but not delete routers, guest logins or staff access.
CREATE OR REPLACE FUNCTION public.block_support_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.acting_support_business(auth.uid()) IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Support sessions cannot delete this. Ask the account owner to do it.';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL THEN
      RAISE EXCEPTION 'Support sessions cannot remove this. Ask the account owner to do it.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_support_no_delete ON public.routers;
CREATE TRIGGER trg_support_no_delete BEFORE DELETE ON public.routers FOR EACH ROW EXECUTE FUNCTION public.block_support_delete();
DROP TRIGGER IF EXISTS trg_support_no_delete ON public.vouchers;
CREATE TRIGGER trg_support_no_delete BEFORE DELETE ON public.vouchers FOR EACH ROW EXECUTE FUNCTION public.block_support_delete();
DROP TRIGGER IF EXISTS trg_support_no_delete ON public.staff_wifi_access;
CREATE TRIGGER trg_support_no_delete BEFORE DELETE OR UPDATE ON public.staff_wifi_access FOR EACH ROW EXECUTE FUNCTION public.block_support_delete();

-- Public voucher lookups: remember misses per caller so guessing can be slowed down.
CREATE TABLE IF NOT EXISTS public.voucher_lookup_misses (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  caller text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS voucher_lookup_misses_caller_at ON public.voucher_lookup_misses (caller, at DESC);
ALTER TABLE public.voucher_lookup_misses ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.voucher_lookup_blocked(_caller text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*) >= 10 FROM public.voucher_lookup_misses WHERE caller = _caller AND at > now() - interval '10 minutes';
$$;

CREATE OR REPLACE FUNCTION public.voucher_lookup_miss(_caller text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.voucher_lookup_misses (caller) VALUES (_caller);
  DELETE FROM public.voucher_lookup_misses WHERE at < now() - interval '1 day';
END; $$;

REVOKE ALL ON FUNCTION public.voucher_lookup_blocked(text), public.voucher_lookup_miss(text), public.block_support_delete() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.voucher_lookup_blocked(text), public.voucher_lookup_miss(text) TO service_role;
