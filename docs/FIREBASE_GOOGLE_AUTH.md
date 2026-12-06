# ORYN Craft: Firebase + Supabase Google authentication

This change adds Google sign-in through Firebase Auth on Web and Android, while also creating a Supabase Auth session from the same Google ID token. Supabase remains the app's database, storage, realtime and application backend. Existing Supabase email magic-link authentication remains available. Phone authentication is intentionally not included.

## Required provider setup

Use the existing Firebase project **adnantahirorg**.

1. In Firebase Console → Authentication → Sign-in method, enable **Google**. Do not enable Phone for this integration.
2. In Firebase Project settings → General → Your apps, register a Web app named `ORYN Craft Web` if one does not already exist. Copy its Firebase config values into the environment variables below.
3. In Google Cloud Console → APIs & Services → Credentials, create:
   - A **Web application** OAuth client. Add the production web origin (currently `https://oryn-craft.pages.dev`) and any local development origin as authorized JavaScript origins.
   - An **Android** OAuth client for package `com.oryncraft`. Add the SHA-1 fingerprint(s) for the Android signing certificate(s) used by EAS / Play App Signing. Include SHA-256 fingerprints where available.
4. In Firebase Authentication → Settings → Authorized domains, add `oryn-craft.pages.dev` and any required local development hostname.
5. In Supabase Dashboard → Authentication → Providers → Google, enable Google and configure the same Google OAuth client credentials. Supabase must accept both the Web and Android client IDs (comma-separated if the dashboard field supports multiple IDs). This second provider configuration is required because the app deliberately creates a Supabase session too; Firebase tokens are not Supabase tokens.
6. Configure the environment variables below in local development and the Web/Android build environments. These are public client identifiers/config values, not service-account secrets.

## Environment variables

```dotenv
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=

EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
```

The Firebase `projectId` is pinned in code to `adnantahirorg`; do not replace it with a new project ID.

## Runtime behavior

- Google button obtains a Google ID token using Expo AuthSession.
- That token is independently exchanged with Firebase Auth and Supabase Auth.
- Firebase persists its own user session (AsyncStorage on Android; browser persistence on Web).
- Supabase continues to provide the session used by existing RLS-protected database and storage operations.
- Sign-out clears both sessions.
- Supabase magic-link email sign-in remains unchanged and is not silently replaced.
- No phone-number or SMS flow is added.

## Build and verification

Install the Expo SDK 56-compatible dependencies:

```sh
npx expo install firebase @react-native-async-storage/async-storage expo-auth-session expo-crypto expo-web-browser
```

Then run:

```sh
npx expo-doctor
npx tsc --noEmit
npx expo export --platform web --output-dir dist-web
```

Android Google OAuth must be tested in a development or production build with the correct signing SHA-1. Expo Go is not a valid end-to-end test for the production Android OAuth redirect. Verify that both Firebase Authentication and Supabase Authentication show the Google user after a successful sign-in, and that an existing prompt can still be read/written through Supabase.

## Important migration note

This implementation intentionally does not link or merge accounts automatically based only on matching email addresses. Firebase and Supabase are separate identity stores. Existing Supabase users should continue using their existing sign-in method until an explicit, verified account-linking flow is implemented.
