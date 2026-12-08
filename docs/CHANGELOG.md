# Limo Chat 2.16.0 — Shared Limo Decision\n\n- Replace local-only polls with persistent community polls backed by Supabase.\n- Enforce one vote per authenticated account, validate options and poll state in Postgres, and let poll creators close polls.\n- Keep individual ballot rows private; return only aggregate counts and the current user's vote state through a restricted RPC.\n- Broadcast poll activity using only the poll identifier, without disclosing voter identity or selected option.\n- Preserve the original v2.13 UI shell and five-tab navigation.\n- Additive migrations only; existing chat, profile and message data remain unchanged.\n\n# Changelog

## 2.16.0 — Shared polls and feature hub
- Preserve the exact v2.13 UI shell, grouped settings and five-tab navigation.
- Harden profile recovery with the authenticated `ensure_limo_profile` RPC fallback and isolate non-critical post-login UI/data steps from valid auth sessions.
- Fix lazy loading so all v2.14 and new feature routes load through the feature module.
- Add a searchable Apps entry point for the Limo feature hub, with explicit active, experimental and planned statuses.
- Add Limo Live as a manual, disclosed handoff to an external translation service; no automatic chat translation is claimed.
- Upgrade Limo Decision to shared Supabase-backed polls with one vote per account, optional expiry, owner close action and realtime refresh.
- Restrict raw vote-row reads to the current voter; expose only aggregate option counts and the caller's own-vote flag through a security-definer RPC.
- Add scoped landing pages for Limo Voice, Inbox, Offline, Studio and Reputation without claiming missing video/group calls, server voting or a live reputation score.
- Refresh the service-worker cache and query matching for the v2.15.8 modules.
- No Supabase migration, destructive schema operation or user-data rewrite.

## 2.15.7 — Restore v2.13 interface
- Restore the original v2.13 index shell, CSS, screen markup, compact grouped settings, and five-tab navigation.
- Preserve current bounded session initialization and the v2.14 feature add-on.
- No database changes.

## 2.14 — Complete
- Added a standalone Limo 2.14 module and integrated navigation for App Center, Limo Shell, Security Chat beta, Contact Notebook and Limo World Professional.
- Added local Limo Games and Music modules, RLS-protected marketplace listings, community updates and Live Poster event announcements.
- Added account-private contacts, encrypted-message storage, social/job, marketplace and event tables through additive migrations.
- Applied least-privilege Data API grants and revoked anonymous access to new tables.
- Preserved the existing Supabase project and existing user tables.
- Retained existing offline and messenger functionality; no claim of Signal protocol, full audited E2EE, checkout or live video.

## 2.13 — 2026-12-02
- Added local offline workspace for notes, drafts, contacts and JSON backup export.
- Added account-scoped local text outbox; queued messages remain pending until confirmed by Supabase.
- Expanded service-worker caching to the esm.sh dependency graph and added offline recovery.
- Reorganized source, Supabase migrations/functions, docs and tests.
- Reworked Apps into responsive icon tiles inspired by the supplied sketch.
- Kept the existing Supabase project and user data; no database migration required.

## 2.12
- Profile editing, Limo Shell themes, per-chat wallpaper and splash recovery.

## 2.15.3 — Login initialization and database ACL hardening
- Replace String.replaceAll in the profile identity renderer for legacy Android browser compatibility.
- Separate authenticated profile validation from UI/realtime initialization so non-critical post-login failures cannot invalidate a valid session.
- Add stage-specific diagnostics for profile initialization failures.
- Revoke unnecessary anon grants from authenticated-only tables while preserving authenticated privileges and RLS.
- No existing user, message, chat, or business data is deleted or rewritten.

## 2.15.4 — Settings profile DOM repair
- Fix the post-login null dereference: the reference-style settings rebuild detached the original `#settings-name` and `#settings-username` nodes.
- Move the original ID-bearing nodes into the settings hero instead of creating disconnected mirror elements.
- No database or user-data changes.

## 2.15.5 — Restore compact v2.14 interface
- Restore the compact horizontal profile card and grouped settings rows from v2.14; remove the oversized profile hero and flattened settings panel.
- Keep the five-item bottom navigation: Chats, Calls, Apps, Settings, Profile.
- Remove the duplicate settings shortcut from the chat header and place the phone-contact import plus at the end of the header actions.
- Preserve theme previews, app grouping, phone contact import, secure-chat shortcut, and v2.15.4 login fixes.
- No database changes.

## 2.15.6 — Restore exact v2.13 interface
- Restore the original v2.13 HTML/CSS interface baseline, five-tab navigation, compact settings profile card and grouped settings rows.
- Stop loading the v2.15 UI overlay on top of the original interface.
- Preserve the v2.14 feature module, Supabase integration, login/session repairs, offline workspace and existing user data.
- No database changes.


# 2.22.3 — Profile, scrolling and Limo Space

- Fix profile screen flex sizing, mobile scroll reachability, safe-area spacing and compact-screen layout.
- Rebuild Limo Space as a chat-first workspace with searchable space rows, invitation flow, realtime chat and dedicated task/note tabs.
- Add member-scoped Supabase Realtime messages with row-level security and server-validated sender identity.
- Add an additive database migration only; existing user and workspace data are retained.

# 2.22.7 — App Center ad management polish

- Add editing for existing promotional slides, including schedule, active state, destination URL, order and duration.
- Allow replacing an ad image without re-uploading when editing metadata; old assets are cleaned up after successful replacement.
- Add landscape (16:6) and portrait (3:4) ad layouts with responsive carousel sizing.
- Add an additive Supabase migration for the orientation field; existing ads default to landscape and existing data is retained.
- Apply `supabase/migrations/20261208111500_limo_v2_22_7_app_ads_editor_orientation.sql` after the App Ads migration.

# 2.22.8 — Space trigger permission hardening

- Revoke direct API execution of the internal Space message sender-name trigger function; trigger-based message validation remains intact.
- No existing message, account or media data is modified.
