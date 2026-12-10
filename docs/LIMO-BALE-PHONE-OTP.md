# Limo Chat — Bale phone verification

## Registration flow
1. The user selects Create account, enters a Limo username, password, and international-format phone number.
2. Limo creates a short-lived challenge and displays a random connection code.
3. The user opens the official Bale bot, sends the connection code, and taps the bot's request-contact button to share their own phone number.
4. The webhook checks that the shared contact belongs to the sender and that its normalized number matches the number entered in Limo.
5. Only after that match does the bot send a six-digit OTP to the same Bale private chat. The code expires after five minutes and has at most five attempts. After expiry or exhaustion, the form offers a fresh challenge and code.
6. The browser submits the code to the Supabase Edge Function. The OTP is compared server-side using an HMAC hash; the browser never receives the expected OTP.
7. After verification, Supabase Auth signup includes the challenge ID. A BEFORE INSERT trigger atomically claims the verified challenge, then an AFTER INSERT trigger writes the phone mapping. If either trigger fails, account creation is rolled back.

## Security and privacy
- The phone and OTP hashes live in service-role-only tables with RLS enabled and no grants to anon/authenticated.
- Phone numbers are not put in profiles, public app metadata, or user JWT claims.
- The challenge uses an independent random polling token. Only its hash is stored.
- The connection code, OTP and poll token expire; the challenge and OTP are single-use.
- Existing password login is unchanged. The Google button is hidden during registration. A new account created via an alternate Auth path is still rejected unless the server has verified a challenge.
- The Edge Function uses the environment secret BALE_BOT_TOKEN. Never add this token to GitHub, frontend JavaScript or chat messages.

## Required deployment setup
1. Revoke the bot token that was shared in chat and create a new token from Bale's bot management interface.
2. In Supabase Dashboard, open Edge Functions → Secrets and add BALE_BOT_TOKEN with the new value. Do not commit it.
3. Open the deployed Edge Function health endpoint and confirm configured=true.
4. Register a test phone number in Limo, send the connection code to the bot, share the same account's contact, verify the OTP, and confirm the new account is created.
5. Test wrong, expired, reused and already-registered phone codes before enabling this flow for all users.

## Important operational notes
- Bale bots cannot initiate a private chat solely from a phone number. The user must open/start the bot and send the connection code first.
- The flow is Bale in-app verification, not SMS. Delivery requires the user to have access to the Bale account and bot chat.
- The function refuses to replace a webhook URL it does not own. If the bot already has another webhook, coordinate that integration before changing it.
- The database guard is active. Until BALE_BOT_TOKEN is configured and the bot webhook is verified, new signups intentionally fail closed; existing account login remains available.
