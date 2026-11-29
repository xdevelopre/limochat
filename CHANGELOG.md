# Changelog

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
