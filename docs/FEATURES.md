# Limo Chat 2.14 — Feature status

## Existing platform retained
- Existing Persian RTL messenger, chats, groups/channels, profile, account switching, sessions, notifications and current Supabase data.
- Existing offline app shell, local notes/drafts, account-scoped text outbox, calls and voice-message capabilities remain.

## 2.14 additions
- Limo Shell: Aero, Light, Dark, Carbon and Neon themes plus custom accent color and reset.
- Contact Notebook: account-scoped contacts with private notes, username linking, search, edit/delete and private-chat shortcut.
- Security Chat (Beta): client-side AES-256-GCM using Web Crypto and PBKDF2-derived shared passphrase; only ciphertext and IV are stored.
- Security limitation: this is not Signal or a full audited E2EE protocol; no authenticated key exchange, ratchet, forward secrecy or recovery.
- Limo App Center: integrated launcher for built-in features.
- Limo Games: local dice and number-guessing mini games.
- Limo Music: local browser playback of audio files selected by the user; no upload or streaming service.
- Limo Market: RLS-protected product/service listings and seller contact details; no checkout, payments or escrow.
- Limo News: community updates drawn from user posts; they are not editorially verified external news.
- Live Poster Board: RLS-protected event announcements with date, location and optional HTTPS poster image; not live video streaming.
- Limo World Professional: social feed, comments, likes, follows and job listings.

## Database
- Additive migrations only. New tables are protected by RLS and explicitly granted to authenticated users for the Data API.
- Anonymous table privileges are revoked on the new tables; authenticated privileges follow least-privilege ACLs.
- No existing production table is dropped or rewritten by these migrations.

## Limitations
- External music services, payment processing, job verification and third-party app installation are not claimed as live features.
- Online authentication, realtime messaging and server synchronization require internet.
