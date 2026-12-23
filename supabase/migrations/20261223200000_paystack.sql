-- Paystack (cards + M-Pesa) as a payment provider for subscription payments.
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_provider_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_provider_check CHECK (provider IN ('mpesa','stripe','paystack'));

-- Activation now records which provider was used and keeps the provider's receipt on the invoice.
CREATE OR REPLACE FUNCTION public.activate_subscription_payment(_payment_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; inv record; sub record; base timestamptz;
BEGIN
  SELECT * INTO p FROM public.payments WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND OR p.status <> 'paid' OR (p.metadata->>'kind') IS DISTINCT FROM 'subscription' THEN RETURN false; END IF;
  SELECT * INTO inv FROM public.invoices WHERE id = (p.metadata->>'invoice_id')::uuid FOR UPDATE;
  IF NOT FOUND OR inv.status = 'paid' OR inv.business_id <> p.business_id THEN RETURN false; END IF;
  SELECT * INTO sub FROM public.subscriptions WHERE business_id = inv.business_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  base := CASE WHEN sub.status = 'active' AND sub.current_period_end > now() THEN sub.current_period_end ELSE now() END;
  UPDATE public.invoices SET status = 'paid', paid_at = now(),
    mpesa_reference = COALESCE(p.metadata->>'mpesa_receipt', p.metadata->>'paystack_reference', p.provider_ref)
  WHERE id = inv.id;
  UPDATE public.subscriptions SET
    status = 'active', plan_id = inv.plan_id, pending_plan_id = NULL, grace_until = NULL,
    current_period_start = CASE WHEN sub.status = 'active' AND sub.current_period_end > now() THEN sub.current_period_start ELSE now() END,
    current_period_end = base + interval '30 days',
    payment_method = CASE WHEN p.provider = 'paystack' THEN COALESCE(p.metadata->>'channel', 'paystack') ELSE p.provider END
  WHERE id = sub.id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_subscription_payment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_subscription_payment(uuid) TO service_role;
