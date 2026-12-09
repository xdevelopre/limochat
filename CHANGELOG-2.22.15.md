# Limo Chat 2.22.15

## Profile feed refinements
- Display real public display names/usernames on post comments when profile visibility allows it.
- Limit the profile lookup query to commenters only; likes and story views do not trigger unnecessary profile reads.
- Keep profile interaction refreshes on the RLS-protected Realtime channel.
- Bump the feature module build URL to prevent Service Worker cache reuse after the final profile-feed changes.

## Compatibility
- Retains the additive profile social migration from 2.22.13.
- No destructive database operations or user-data resets.
