# Limo Chat 2.22.40

## Voice assistant
- Connected the existing locally executed Tiny-AVA v2 Persian/English TTS bridge to the Limo assistant orb.
- The local engine synthesizes speech in sentence-sized audio chunks and reports first-use model download progress.
- The pinned Tiny-AVA model assets remain hosted by the upstream GitHub repository and are cached locally by the browser; they are not downloaded again for each app release.
- The microphone can interrupt playback. In voice mode, listening resumes after the spoken reply when browser SpeechRecognition is supported.
- Browser SpeechRecognition remains the STT provider; this TTS model does not recognize incoming speech.

## Safer incremental app updates
- Added a SHA-256 release manifest for changed app entry points and voice modules.
- The service worker validates the manifest and critical modules before activation.
- Unchanged assets are reused by exact URL; versioned changed modules receive new URLs.
- The two previous app-shell caches are retained for offline recovery.
- IndexedDB, localStorage, Supabase records, and the independent Tiny-AVA model cache are not cleared by app upgrades.

## Compatibility
- GitHub Pages and the existing Supabase project are retained.
- Existing Azure-backed remote TTS remains an optional fallback; no provider secrets or database migrations were changed.
- First-time microphone access still requires the browser's permission prompt.
