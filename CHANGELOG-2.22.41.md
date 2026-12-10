# Limo Chat 2.22.41

## Voice model download experience
- Added a centered consent dialog before the local Persian voice model is downloaded.
- Added a black “شروع بارگیری” action and a live, accessible progress indicator.
- The existing dedicated Tiny-AVA Cache Storage namespace remains unchanged across app releases.
- Completed model files remain cached if a later file download fails; retry reuses completed files.
- The app requests persistent browser storage when supported.

## Compatibility and privacy
- Uses the existing Tiny-AVA v2 model, GitHub Pages frontend and current Supabase project.
- No database migrations, account records, messages, contacts or settings are changed.
- Speech recognition remains browser-provided; this release updates local TTS download UX, not STT.
