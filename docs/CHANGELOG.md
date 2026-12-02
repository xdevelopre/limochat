# Changelog


## 2.11 — 2026-11-29
- Replaced the fake sign-out/add-account flow with up to five per-device account slots and one-tap session switching using Supabase refresh sessions; passwords are never stored.
- Adding an account saves the current session locally, then opens sign-in for the second account; both accounts appear in the switcher after successful sign-in.
- Normal logout is local-device only so other saved accounts and remote sessions are not revoked.
- Fixed Google OAuth redirect selection: local file/localhost launches now redirect to the canonical GitHub Pages HTTPS URL instead of an unusable localhost file path.
- Improved Google OAuth error messages and removed the unsupported account-linking shortcut from the UI. Google Provider credentials and the Supabase redirect allowlist still require owner configuration.


## 2.10 — 2026-11-29
- Added missing `chat_read_states`, `push_subscriptions` and persistent `chat_states.archived` schema with owner-scoped RLS.

## 2.09 — 2026-11-29
- Hardened signup/profile bootstrap against duplicate usernames.

## 2.08 — 2026-11-29
- Fixed profile avatar Storage bucket and owner-scoped upload policies.
- Enabled regular voice-note uploads for private and global chats.
- Added official-account badges for @developer, @admin and @reports.
- Added public user profile view from chat avatars and sender names.
- Added customizable inbox tabs backed by user preferences.
- Added in-app message/call notifications and Realtime updates.
- Added Google OAuth entry and Google identity linking UI; provider credentials remain owner-configured.
- Added account switch flow without storing passwords.
- Displayed Premium expiry date and remaining days.
- Replaced invalid direct Storage-table cleanup with message-row cleanup only.
- Refreshed PWA cache and static tests.

## 2.07 / 2.06
- Security hardening and media/profile/notification schema changes. See migration files.

## 2.05
- Stability and profile baseline release. Historical release notes remain in `FIX-NOTES.md`.
