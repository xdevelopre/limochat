# Limo Chat 2.22.14

## Realtime polish
- Refresh profile post likes/comments and story audience counts from the protected Realtime interaction stream.
- Bump the versioned feature module URL so browsers and Service Workers cannot reuse the earlier cached bundle.


## Chat layout and dark theme
- Force received direct/private messages to the physical left and the current user's messages to the physical right, independently of document direction.
- Preserve Persian RTL and English LTR text direction inside each bubble.
- Replace pale dark-theme outgoing bubbles with dark green/charcoal surfaces and high-contrast text in Dark and Carbon themes.

## Profile stories
- Keep the full-screen viewer and add a visible unique-view counter.
- Record one view per authenticated user per public story.
- Load audience counts before opening a story from another user's profile.
- Keep 24-hour story expiry and private-profile visibility rules.

## Profile posts
- Add real likes and comments backed by Supabase rows.
- Enforce one like per user per post and one view per user per story with partial unique indexes.
- Limit comment text to 1,000 characters.
- Allow users to remove their own likes/comments and profile owners to moderate comments on their posts.
- Apply RLS to every interaction row; private profile content and suspended accounts remain excluded from public interactions.

## Database
- Applied additive migration: `limo_profile_content_social_interactions`.
- Added `limo_profile_content_interactions` with RLS, indexes, grants, and Realtime publication membership.
- No existing profile content or media was deleted or rewritten.

## Verification
- JavaScript syntax checks passed for `src/limo-v2.js`, `src/limo-core.js` (module syntax), and `sw.js`.
- Confirmed unique HTML IDs, required story viewer controls, CSS brace balance, current module build references, RLS enabled, 3 interaction policies, 5 indexes, and Realtime publication membership.
- Supabase interaction table was empty at rollout; no synthetic user posts or comments were created.
- Existing project-level Supabase warnings remain outside this release's scope.
