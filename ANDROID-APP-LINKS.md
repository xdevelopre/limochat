# Android App Links — Limo Chat

Package ID: `com.xdeveloper.limochat`

Web origin: `https://xdevelopre.github.io`

GitHub Pages base path: `/limochat/`

## Important

The web application now creates stable HTTPS links for group/channel invitations and Premium:
- Group/channel invite: `https://xdevelopre.github.io/limochat/?join=INVITE_CODE`
- Premium page: `https://xdevelopre.github.io/limochat/?open=premium`
- World page: `https://xdevelopre.github.io/limochat/?open=world`
- User profile/chat: `https://xdevelopre.github.io/limochat/?user=USERNAME`

The web app retains these parameters while a visitor signs in or registers. After authentication, the invite is redeemed using the existing `limo_join_chat_by_invite` RPC; Premium and World routes are opened after the authenticated session is ready.

**A website cannot force an already-installed Android app to open by itself.** For HTTPS links to open the Myket-installed Android package directly, the Android application must declare and verify Android App Links. The signing certificate fingerprint is required; it cannot safely be guessed.

## AndroidManifest.xml

Add this intent filter inside the main activity (keep the existing launcher filter):

```xml
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data
        android:scheme="https"
        android:host="xdevelopre.github.io"
        android:pathPrefix="/limochat/" />
</intent-filter>
```

The activity must accept the incoming intent's complete data URI and load that URL in the app's WebView (or route it to the existing web container). Do not discard the query string: `join`, `open`, `user`, and `chat` are the routing parameters.

## Digital Asset Links

After obtaining the **app-signing SHA-256 certificate fingerprint for the exact APK distributed by Myket**, publish this file:

`/.well-known/assetlinks.json`

Example structure (replace the fingerprint with the real release certificate fingerprint):

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.xdeveloper.limochat",
      "sha256_cert_fingerprints": [
        "REPLACE_WITH_REAL_MYKET_RELEASE_SIGNING_SHA256"
      ]
    }
  }
]
```

It must be publicly reachable over HTTPS with JSON content type. Do not publish the placeholder fingerprint. If Myket re-signs the APK, use the certificate that actually signs the distributed app.

## Fallback behavior

- When the app is installed and App Links are verified, Android opens the app and passes the full URL.
- When the app is not installed, the HTTPS link opens the Limo Chat website.
- The website's Install page provides a Myket listing link and a PWA installation option.
- The website also exposes an Android `intent://` launch helper for explicit in-page launch attempts, with the HTTPS page as browser fallback.

## Verification checklist

1. Install the exact Myket release APK.
2. Confirm `assetlinks.json` contains that APK's real signing fingerprint.
3. Run `adb shell pm get-app-links com.xdeveloper.limochat` and confirm the host is verified.
4. Test a group invite URL and confirm the app receives the entire `?join=...` query.
5. Test `?open=premium` while signed out; sign in and confirm Premium opens.
6. Test the same links with the app uninstalled; the website must remain usable.
