ALTER TABLE public.client_interactions ADD COLUMN follow_up_due_at timestamptz, ADD COLUMN follow_up_completed_at timestamptz;
UPDATE public.client_interactions SET follow_up_due_at = next_follow_up_at WHERE next_follow_up_at IS NOT NULL;
CREATE INDEX client_interactions_pending_due_idx ON public.client_interactions (follow_up_due_at, id) WHERE follow_up_completed_at IS NULL AND follow_up_due_at IS NOT NULL;
CREATE OR REPLACE FUNCTION public.sync_client_follow_up() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.follow_up_due_at := NEW.next_follow_up_at;
    NEW.follow_up_completed_at := NULL;
  ELSIF NEW.next_follow_up_at IS DISTINCT FROM OLD.next_follow_up_at THEN
    NEW.follow_up_due_at := NEW.next_follow_up_at;
    NEW.follow_up_completed_at := NULL;
  ELSIF NEW.follow_up_due_at IS DISTINCT FROM OLD.follow_up_due_at THEN
    IF NEW.follow_up_due_at IS NULL THEN RAISE EXCEPTION 'La nueva fecha es obligatoria'; END IF;
    NEW.follow_up_completed_at := NULL;
  ELSIF NEW.follow_up_completed_at IS DISTINCT FROM OLD.follow_up_completed_at THEN
    IF NEW.follow_up_completed_at IS NULL OR OLD.follow_up_due_at IS NULL THEN RAISE EXCEPTION 'Seguimiento inválido'; END IF;
    NEW.follow_up_completed_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_client_follow_up() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sync_client_follow_up BEFORE INSERT OR UPDATE ON public.client_interactions FOR EACH ROW EXECUTE FUNCTION public.sync_client_follow_up();
CREATE OR REPLACE FUNCTION public.manage_client_follow_up(_interaction_id uuid, _due_at timestamptz DEFAULT NULL, _complete boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_row public.client_interactions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Acceso restringido' USING ERRCODE = '42501'; END IF;
  SELECT * INTO current_row FROM public.client_interactions WHERE id = _interaction_id FOR UPDATE;
  IF NOT FOUND OR current_row.follow_up_due_at IS NULL OR current_row.follow_up_completed_at IS NOT NULL THEN RAISE EXCEPTION 'El seguimiento ya no está pendiente'; END IF;
  IF _complete AND _due_at IS NOT NULL THEN RAISE EXCEPTION 'Elige completar o reprogramar'; END IF;
  IF _complete THEN
    UPDATE public.client_interactions SET follow_up_completed_at = now() WHERE id = _interaction_id;
  ELSE
    IF _due_at IS NULL THEN RAISE EXCEPTION 'La nueva fecha es obligatoria'; END IF;
    UPDATE public.client_interactions SET follow_up_due_at = _due_at WHERE id = _interaction_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.manage_client_follow_up(uuid, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_client_follow_up(uuid, timestamptz, boolean) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.client_follow_up_authors() RETURNS TABLE (user_id uuid, email text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
SELECT DISTINCT created_by, author_email FROM public.client_interactions WHERE (SELECT public.is_staff((SELECT auth.uid()))) ORDER BY author_email;
$$;
REVOKE ALL ON FUNCTION public.client_follow_up_authors() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.client_follow_up_authors() TO authenticated, service_role;
COMMENT ON COLUMN public.client_interactions.next_follow_up_at IS 'Original follow-up date recorded with the interaction; agenda rescheduling leaves it unchanged.';
COMMENT ON COLUMN public.client_interactions.follow_up_due_at IS 'Current follow-up deadline, independent of the historical interaction.';