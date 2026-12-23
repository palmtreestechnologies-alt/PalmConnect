-- Palm Trees staff who sign up through a valid support invite get a profile only: no business of their own.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_business_id UUID;
  biz_name TEXT;
  biz_type public.business_type;
  provided BOOLEAN;
  inv_token TEXT;
BEGIN
  inv_token := NULLIF(trim(NEW.raw_user_meta_data->>'support_invite'), '');
  IF inv_token IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.support_invites i
     WHERE i.token = inv_token AND i.used_at IS NULL AND i.expires_at > now()
       AND (i.email IS NULL OR i.email = lower(NEW.email))
  ) THEN
    INSERT INTO public.profiles (id, business_id, full_name, email, phone)
    VALUES (NEW.id, NULL,
            COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
            NEW.email, NEW.raw_user_meta_data->>'phone');
    RETURN NEW;
  END IF;

  provided := NULLIF(trim(NEW.raw_user_meta_data->>'business_name'), '') IS NOT NULL;
  biz_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'business_name'), ''), 'My Business');
  BEGIN
    biz_type := COALESCE((NEW.raw_user_meta_data->>'business_type')::public.business_type, 'restaurant');
  EXCEPTION WHEN invalid_text_representation THEN
    biz_type := 'restaurant';
  END;

  INSERT INTO public.businesses (name, type, email, phone, onboarded_at)
  VALUES (biz_name, biz_type, NEW.email, NEW.raw_user_meta_data->>'phone', CASE WHEN provided THEN now() END)
  RETURNING id INTO new_business_id;

  INSERT INTO public.profiles (id, business_id, full_name, email, phone)
  VALUES (NEW.id, new_business_id,
          COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
          NEW.email,
          NEW.raw_user_meta_data->>'phone');

  INSERT INTO public.user_roles (user_id, role, business_id)
  VALUES (NEW.id, 'business_owner', new_business_id);

  RETURN NEW;
END;
$$;
