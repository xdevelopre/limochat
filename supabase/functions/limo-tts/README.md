# Limo Chat remote speech (TTS)

The `limo-tts` Edge Function converts assistant text into MP3 on the server. The browser does not download a local speech model.

## Required production secrets

Set these in **Supabase Dashboard → Edge Functions → Secrets**:

- `AZURE_SPEECH_KEY`: the Speech resource key from Azure.
- `AZURE_SPEECH_REGION`: the resource region slug, for example `westeurope` or `eastus`.

Do not put either value in GitHub, frontend JavaScript, chat messages, or this repository.

## Provider setup

Create an Azure AI Speech resource and choose the Free (F0) tier if available. Azure lists 500,000 free Neural text-to-speech characters per month for F0; confirm the current regional availability and billing terms in your Azure account.

After adding both secrets in Supabase, the function reads them automatically; redeployment is not required. The default Persian voice is `fa-IR-DilaraNeural`; the function also allows Persian male voice selection to be added later.

## Request contract

Authenticated POST to `/functions/v1/limo-tts`:

```json
{ "text": "سلام، چطور می‌توانم کمک کنم؟", "locale": "fa-IR" }
```

The response is `audio/mpeg` (MP3). Text is not persisted by this function; the request is forwarded to the speech provider for synthesis.
