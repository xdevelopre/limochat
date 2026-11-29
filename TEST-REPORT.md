# Limo Chat 2.10 — Test report

## Static verification

`node test-static.mjs`: **68 passed, 0 failed**.

Checks include HTML and JavaScript syntax, TypeScript Edge Function syntax, duplicate IDs, local asset references, manifest JSON, module loader, RLS/migration markers, profile upload wiring, voice-note wiring, custom inbox tabs, official-account lookup, notification table use, Google OAuth entry points, Premium expiry text, and PWA cache version.

## Live Supabase checks completed

- Migration ledger contains 2.05, 2.06, 2.07, 2.08, 2.09 and 2.10.
- `profile-avatars` bucket exists.
- `chat_media_audio_insert_authenticated` policy exists.
- Three official accounts were seeded for the existing `developer`, `admin` and `reports` profiles.
- `limo_notifications` table exists with RLS and per-user access policies.
- `limo_notifications` is in the `supabase_realtime` publication.
- `limo_cleanup_expired_media()` no longer references `storage.objects`; cron continued invoking the function after the fix and the prior direct-storage-deletion log stopped appearing in the inspected later log window.
- No user/chat/message rows were deleted by the migrations.

## Not verified end-to-end

- Microphone permission, actual audio recording and playback on the user's Android device.
- Real file upload and read under a logged-in browser session.
- Profile save under the user's actual session and profile data.
- Realtime notifications between two real accounts.
- Google OAuth sign-in; the Google provider still requires the owner's Client ID/Secret and redirect configuration.
- WebRTC call between two devices/networks. STUN-only calls can fail behind symmetric NAT/CGNAT/firewalls; TURN relay credentials are not configured.
- Web Push delivery after the app is fully closed.

## Important limitations

A passing static test is not proof that the browser integration works on every device. The database changes are live, but browser-based two-account testing is still required. Expired message rows are cleaned by cron; expired/orphan Storage objects are not automatically removed until a Storage API cleanup worker is installed. No service-role key, Google secret, or TURN credential is included in the public ZIP.
