CREATE TABLE public.client_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  author_email text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('call','email','whatsapp','visit')),
  outcome text NOT NULL CHECK (outcome IN ('interested','no_answer','follow_up','not_interested','sale_closed')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  next_follow_up_at timestamptz,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.client_interactions TO authenticated;
GRANT ALL ON public.client_interactions TO service_role;
ALTER TABLE public.client_interactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read client interactions" ON public.client_interactions FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can record client interactions" ON public.client_interactions FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX client_interactions_client_date_idx ON public.client_interactions(client_id, occurred_at DESC, id DESC);
CREATE INDEX client_interactions_author_date_idx ON public.client_interactions(created_by, occurred_at DESC);
CREATE INDEX client_interactions_order_idx ON public.client_interactions(order_id);
CREATE INDEX client_interactions_follow_up_idx ON public.client_interactions(next_follow_up_at) WHERE next_follow_up_at IS NOT NULL;
CREATE FUNCTION public.validate_client_interaction() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.author_email := coalesce(auth.jwt()->>'email', '');
    IF NEW.created_by IS NULL OR NEW.author_email = '' THEN
      RAISE EXCEPTION 'Se requiere una sesión válida para registrar la gestión';
    END IF;
  END IF;
  IF NEW.order_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.orders WHERE id = NEW.order_id AND client_id = NEW.client_id) THEN
    RAISE EXCEPTION 'La venta relacionada debe pertenecer al mismo cliente';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.validate_client_interaction() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_client_interaction_before_write BEFORE INSERT OR UPDATE ON public.client_interactions FOR EACH ROW EXECUTE FUNCTION public.validate_client_interaction();