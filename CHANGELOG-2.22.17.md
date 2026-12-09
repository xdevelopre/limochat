# Limo Chat 2.22.17

## Inbox and stories
- Moved the story rail, inbox filters and chat list into one vertical scroll container. Stories now scroll away with the conversation list instead of remaining pinned.
- Added a persistent, explicit Add story action even when the user already has an active story.
- Added direct story and post composer shortcuts in the profile header.
- Kept the user's own story viewer separate from the add-story action.

## Profile publishing
- Tightened public publishing checks: public stories/posts require the profile's public state to be explicitly confirmed by the signed-in profile. Private posts/stories remain available through the private visibility option.
- Replaced an ambiguous permission failure with a direct privacy explanation.

## Voice messages
- Added tap-to-start / tap-to-stop voice recording while preserving press-and-hold / release-to-send.
- Prevented duplicate recorder startup while microphone permission is pending.
- Kept the existing 200 KB voice guard in Storage and database; this release does not weaken the upload policy.

## Group and channel icons
- Added a visible current-image preview in the existing edit form.
- Added replacement preview, remove and restore controls.
- Uses the existing permission-checked limo_update_chat_details RPC and removes old media after a successful clear.
- Private one-to-one chat avatars continue to use the other participant's profile image; a user cannot overwrite another person's profile photo.

## Verification
- Static regression assertions added for scroll ownership, story creation access, voice toggling, privacy gating, and group icon management.
- JavaScript syntax and browser runtime tests are tracked separately; no synthetic messages or media were inserted into real user chats.
