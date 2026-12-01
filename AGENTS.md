- Brand mascot SVGs live in src/assets as bundled files (small vectors, served locally and on hosting).

- Online payments use Bold embedded checkout; the integrity signature is computed in the `bold-signature` edge function from the DB order total, never on the client.

- Keep client activity in `client_interactions`, loaded by a focused client-history component; derive author identity in the database and validate order ownership there so browser input cannot forge attribution or cross-client links.
- Allow multiple interactions to reference one order without a uniqueness constraint; this preserves the sequence of commercial contacts without duplicating orders.
