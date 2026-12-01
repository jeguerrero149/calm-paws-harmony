- Brand mascot SVGs live in src/assets as bundled files (small vectors, served locally and on hosting).

- Online payments use Bold embedded checkout; the integrity signature is computed in the `bold-signature` edge function from the DB order total, never on the client.

- Keep client activity in `client_interactions`, loaded by a focused client-history component; derive author identity in the database and validate order ownership there so browser input cannot forge attribution or cross-client links.
- Allow multiple interactions to reference one order without a uniqueness constraint; this preserves the sequence of commercial contacts without duplicating orders.

- Team access: roles live in `user_roles` (`admin`, `comercial`); RLS uses `public.is_staff()` for shared read/create/edit and `has_role(..., 'admin')` for deletes and admin-only data, so the UI only hides what the database already refuses.
- Team membership is changed only through the `team` edge function (admin-verified, service role); the browser never writes `user_roles`, which prevents privilege escalation.
- Follow-ups keep their current deadline and completion on the interaction separately from its original date; staff use a narrowly scoped RPC to manage shared pending follow-ups without changing historical notes or authors. Agenda day boundaries use America/Bogota, and the agenda reuses the existing client sheet and interaction form to avoid divergent workflows.
- CRM metrics are aggregated in `src/lib/metrics.ts` from interactions in a Bogota-day period; a sale and its amount count once overall while appearing in every channel/adviser that touched it, so the rule is unit-tested without a database function.

- Render the public storefront chrome only outside admin paths, and keep admin sections in URL search parameters so browser back and reload preserve context.
- Aggregate global order metrics separately from interaction metrics using Bogota sale-date bounds, including orders without interactions and excluding cancelled orders from value and units.
- Parse Excel/CSV locally with ExcelJS/PapaParse; persist imports through an invoker-rights transactional RPC with a unique source reference so retries never duplicate orders or leave partial clients/items.
