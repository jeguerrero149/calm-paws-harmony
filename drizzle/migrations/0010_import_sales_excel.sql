ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS import_reference text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_import_reference_unique ON public.orders(import_reference) WHERE import_reference IS NOT NULL;
CREATE OR REPLACE FUNCTION public.import_sales_excel(payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE sale jsonb; line jsonb; client_uuid uuid; order_uuid uuid; client_matches integer; phone_value text; total_value numeric; inserted_count integer := 0; skipped_count integer := 0; client_count integer := 0; date_value timestamptz; ref text;
BEGIN
 IF NOT public.is_staff() THEN RAISE EXCEPTION 'Acceso restringido'; END IF;
 IF jsonb_typeof(payload) <> 'array' OR jsonb_array_length(payload) < 1 OR jsonb_array_length(payload) > 500 THEN RAISE EXCEPTION 'Importa entre 1 y 500 ventas'; END IF;
 PERFORM pg_advisory_xact_lock(684012346);
 FOR sale IN SELECT value FROM jsonb_array_elements(payload) LOOP
  ref := btrim(sale->>'reference');
  IF ref IS NULL OR length(ref) < 1 OR length(ref) > 100 THEN RAISE EXCEPTION 'Referencia inválida'; END IF;
  IF EXISTS(SELECT 1 FROM public.orders WHERE import_reference = ref) THEN skipped_count := skipped_count + 1; CONTINUE; END IF;
  phone_value := regexp_replace(sale->>'phone', '[^0-9]', '', 'g');
  IF length(phone_value) = 10 AND left(phone_value,1) = '3' THEN phone_value := '57' || phone_value; END IF;
  IF phone_value IS NULL OR length(phone_value) < 10 OR length(phone_value) > 15 OR coalesce(btrim(sale->>'name'),'') = '' THEN RAISE EXCEPTION 'Nombre o teléfono inválido para %', ref; END IF;
  IF coalesce(sale->>'status','') NOT IN ('pending','completed','cancelled') THEN RAISE EXCEPTION 'Estado inválido para %', ref; END IF;
  IF coalesce(sale->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Fecha inválida para %', ref; END IF;
  date_value := ((sale->>'date')::date::timestamp AT TIME ZONE 'America/Bogota');
  IF date_value > now() THEN RAISE EXCEPTION 'Fecha futura para %', ref; END IF;
  IF jsonb_typeof(sale->'items') <> 'array' OR jsonb_array_length(sale->'items') < 1 OR jsonb_array_length(sale->'items') > 100 THEN RAISE EXCEPTION 'Productos inválidos para %', ref; END IF;
  total_value := 0;
  FOR line IN SELECT value FROM jsonb_array_elements(sale->'items') LOOP
   IF NOT EXISTS(SELECT 1 FROM public.products WHERE id = (line->>'product_id')::uuid) THEN RAISE EXCEPTION 'Producto inexistente para %', ref; END IF;
   IF (line->>'quantity')::numeric IS NULL OR (line->>'quantity')::numeric <= 0 OR (line->>'quantity')::numeric <> trunc((line->>'quantity')::numeric) OR (line->>'quantity')::numeric > 100000 THEN RAISE EXCEPTION 'Cantidad inválida para %', ref; END IF;
   IF (line->>'price')::numeric IS NULL OR (line->>'price')::numeric < 0 OR (line->>'price')::numeric > 1000000000 THEN RAISE EXCEPTION 'Precio inválido para %', ref; END IF;
   total_value := total_value + (line->>'quantity')::integer * (line->>'price')::numeric;
  END LOOP;
  SELECT count(*), (array_agg(id))[1] INTO client_matches, client_uuid FROM public.clients WHERE
   CASE WHEN length(regexp_replace(phone,'[^0-9]','','g'))=10 AND left(regexp_replace(phone,'[^0-9]','','g'),1)='3' THEN '57'||regexp_replace(phone,'[^0-9]','','g') ELSE regexp_replace(phone,'[^0-9]','','g') END = phone_value;
  IF client_matches > 1 THEN RAISE EXCEPTION 'Hay varios clientes con el teléfono de %', ref; END IF;
  IF client_uuid IS NULL THEN
   INSERT INTO public.clients(full_name,phone,email,address,city,department) VALUES(btrim(sale->>'name'),phone_value,nullif(sale->>'email',''),nullif(sale->>'address',''),nullif(sale->>'city',''),nullif(sale->>'department','')) RETURNING id INTO client_uuid;
   client_count := client_count + 1;
  END IF;
  INSERT INTO public.orders(client_id,customer_name,customer_phone,customer_email,customer_address,customer_city,customer_department,total,status,notes,created_at,source,import_reference)
   VALUES(client_uuid,sale->>'name',phone_value,nullif(sale->>'email',''),nullif(sale->>'address',''),nullif(sale->>'city',''),nullif(sale->>'department',''),total_value,sale->>'status',nullif(sale->>'notes',''),date_value,'excel',ref) RETURNING id INTO order_uuid;
  INSERT INTO public.order_items(order_id,product_id,quantity,price) SELECT order_uuid,(value->>'product_id')::uuid,(value->>'quantity')::integer,(value->>'price')::numeric FROM jsonb_array_elements(sale->'items');
  inserted_count := inserted_count + 1;
 END LOOP;
 RETURN jsonb_build_object('created',inserted_count,'skipped',skipped_count,'clients',client_count);
END $$;
REVOKE ALL ON FUNCTION public.import_sales_excel(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_sales_excel(jsonb) TO authenticated, service_role;