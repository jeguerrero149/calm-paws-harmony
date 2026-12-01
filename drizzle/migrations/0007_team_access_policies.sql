CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'comercial'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

DROP POLICY "Clients are viewable by admins" ON public.clients;
CREATE POLICY "Team can read clients" ON public.clients FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Client dogs are viewable by admins" ON public.client_dogs;
CREATE POLICY "Team can read client dogs" ON public.client_dogs FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can read orders" ON public.orders;
CREATE POLICY "Team can read orders" ON public.orders FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can read order items" ON public.order_items;
CREATE POLICY "Team can read order items" ON public.order_items FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can read client interactions" ON public.client_interactions;
CREATE POLICY "Team can read client interactions" ON public.client_interactions FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can record client interactions" ON public.client_interactions;
CREATE POLICY "Team can record client interactions" ON public.client_interactions FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND (SELECT public.is_staff((SELECT auth.uid()))));

GRANT UPDATE ON public.client_interactions TO authenticated;
CREATE POLICY "Team can correct own client interactions" ON public.client_interactions FOR UPDATE TO authenticated
  USING (created_by = (SELECT auth.uid()) AND (SELECT public.is_staff((SELECT auth.uid()))))
  WITH CHECK (created_by = (SELECT auth.uid()) AND (SELECT public.is_staff((SELECT auth.uid()))));

CREATE OR REPLACE FUNCTION public.validate_client_interaction()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.author_email := coalesce(auth.jwt()->>'email', '');
    IF NEW.created_by IS NULL OR NEW.author_email = '' THEN
      RAISE EXCEPTION 'Se requiere una sesión válida para registrar la gestión';
    END IF;
  ELSE
    NEW.id := OLD.id;
    NEW.client_id := OLD.client_id;
    NEW.created_by := OLD.created_by;
    NEW.author_email := OLD.author_email;
    NEW.created_at := OLD.created_at;
  END IF;
  IF NEW.order_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.orders WHERE id = NEW.order_id AND client_id = NEW.client_id) THEN
    RAISE EXCEPTION 'La venta relacionada debe pertenecer al mismo cliente';
  END IF;
  RETURN NEW;
END;
$function$;

DROP POLICY "Payment receipts are viewable by admins" ON storage.objects;
CREATE POLICY "Payment receipts are viewable by team" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'payment-receipts' AND (SELECT public.is_staff((SELECT auth.uid()))));