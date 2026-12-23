-- Lets a router (with its agent key) read the guest login page settings of its own business, and nothing else.
CREATE OR REPLACE FUNCTION public.agent_portal(_router_id uuid, _key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; b record;
BEGIN
  SELECT id, business_id INTO r FROM public.routers
   WHERE id = _router_id AND connection_mode = 'agent' AND agent_key_hash = encode(sha256(convert_to(_key, 'UTF8')), 'hex');
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT name, logo_url, primary_color, welcome_message, terms_and_conditions, redirect_url_after_purchase,
         captive_portal_template, captive_portal_language, support_phone
    INTO b FROM public.businesses WHERE id = r.business_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('name', b.name, 'logo', b.logo_url, 'color', b.primary_color, 'welcome', b.welcome_message,
    'terms', b.terms_and_conditions, 'redirect', b.redirect_url_after_purchase, 'template', b.captive_portal_template,
    'language', b.captive_portal_language, 'supportPhone', b.support_phone);
END; $$;
REVOKE ALL ON FUNCTION public.agent_portal(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_portal(uuid, text) TO service_role;
