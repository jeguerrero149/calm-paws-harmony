- Brand mascot SVGs live in src/assets as bundled files (small vectors, served locally and on hosting).

- Online payments use Bold embedded checkout; the integrity signature is computed in the `bold-signature` edge function from the DB order total, never on the client.

- Keep client activity in `client_interactions`, loaded by a focused client-history component; derive author identity in the database and validate order ownership there so browser input cannot forge attribution or cross-client links.
- Allow multiple interactions to reference one order without a uniqueness constraint; this preserves the sequence of commercial contacts without duplicating orders.

- Team access: roles live in `user_roles` (`admin`, `comercial`); RLS uses `public.is_staff()` for shared read/create/edit and `has_role(..., 'admin')` for deletes and admin-only data, so the UI only hides what the database already refuses.
- Team membership is changed only through the `team` edge function (admin-verified, service role); the browser never writes `user_roles`, which prevents privilege escalation.
