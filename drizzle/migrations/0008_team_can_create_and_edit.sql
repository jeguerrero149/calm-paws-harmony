DROP POLICY "Admins can insert clients" ON public.clients;
CREATE POLICY "Team can insert clients" ON public.clients FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));
DROP POLICY "Admins can update clients" ON public.clients;
CREATE POLICY "Team can update clients" ON public.clients FOR UPDATE TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can insert client dogs" ON public.client_dogs;
CREATE POLICY "Team can insert client dogs" ON public.client_dogs FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));
DROP POLICY "Admins can update client dogs" ON public.client_dogs;
CREATE POLICY "Team can update client dogs" ON public.client_dogs FOR UPDATE TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can insert orders" ON public.orders;
CREATE POLICY "Team can insert orders" ON public.orders FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));
DROP POLICY "Admins can update orders" ON public.orders;
CREATE POLICY "Team can update orders" ON public.orders FOR UPDATE TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY "Admins can insert order items" ON public.order_items;
CREATE POLICY "Team can insert order items" ON public.order_items FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));
DROP POLICY "Admins can update order items" ON public.order_items;
CREATE POLICY "Team can update order items" ON public.order_items FOR UPDATE TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_staff((SELECT auth.uid()))));

-- No-op deny policies: without them access is still denied by default.
DROP POLICY "Orders are not publicly accessible" ON public.orders;
DROP POLICY "Order items are not publicly accessible" ON public.order_items;

DROP POLICY "Admins can upload payment receipts" ON storage.objects;
CREATE POLICY "Team can upload payment receipts" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-receipts' AND (SELECT public.is_staff((SELECT auth.uid()))));