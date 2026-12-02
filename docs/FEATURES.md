# Limo Chat 2.13 — Feature status

- Existing Persian RTL messenger, chats, groups/channels, profile and account switching retained.
- Existing Supabase project and data retained; no database migration required.
- Responsive Apps icon grid and grouped Settings.
- Offline workspace: local notes, drafts, contact notebook and JSON export.
- Account-scoped local text outbox; messages are never shown as delivered until Supabase confirms.
- Service worker caches app shell and esm.sh module dependencies after a successful online load.
- Offline limitations: first installation needs an online visit; fresh login, realtime incoming messages, calls, uploads and synchronization need internet.
- No end-to-end encryption claim.
