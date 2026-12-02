# Limo Chat 2.11 — Feature status

- Persian-first RTL messenger with PWA shell and lime/white visual identity.
- Username/password login, plus Google OAuth with a corrected HTTPS redirect target; Google Provider Client ID/Secret and redirect allowlist must be configured by the project owner.
- Signup profile creation handles duplicate usernames; profile editing, public profile view from chat avatars, bio, username, public ID, avatar upload and official badges.
- Official badge registry for `developer`, `admin`, and `reports` accounts.
- Private chat, global chat, group/channel support, Limo World rooms and Limo Space features retained.
- Voice notes in private/global/public rooms no longer require Premium; upload remains constrained by authenticated owner, path and chat membership.
- Image/video features remain Premium-gated.
- Persistent archive flags, per-chat read cursors and owner-scoped Push subscriptions.
- User-customizable inbox tabs stored in `user_settings.preferences`.
- In-app notifications for private messages and incoming calls; user-scoped RLS and Realtime publication.
- Premium status shows expiry date and remaining days.
- Per-device multi-account switcher supports up to five signed-in accounts and one-tap switching. Refresh sessions are stored locally; passwords are never stored.
- Browser notifications and Web Push controls remain separate. Full background Push needs server VAPID setup.
- WebRTC one-to-one calls use STUN signaling; TURN is not provisioned and reliability varies by network.
- No E2EE claim; no group calling or third-party Mini-App sandbox.
