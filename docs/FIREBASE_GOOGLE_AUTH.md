# ORYN Craft authentication: Firebase + Supabase

ORYN Craft keeps **both authentication systems**. The same Web and Android app expose both providers for email/password access. Google is handled by Firebase and the resulting Google identity is also exchanged with Supabase Auth so the existing Supabase-backed application remains authorized.

## Provider behavior

| Method | Firebase Auth | Supabase Auth |
|---|---:|---:|
| Email/password sign-up | Yes | Yes |
| Email/password sign-in | Yes | Yes |
| Email verification | Yes | Yes |
| Password reset | Yes | Yes |
| Google sign-in/sign-up | Primary | Secondary session for existing Supabase backend |
| Phone/SMS | Not used | Not used |

The sign-in screen lets the user choose **Firebase** or **Supabase** for email/password, and choose **Sign In** or **Sign Up**. The Firebase email/password path also creates/validates the matching Supabase email/password identity because existing ORYN APIs, storage, RLS and Cloudflare media operations currently rely on a Supabase Auth session. Both reset emails are sent from the Firebase option so the two independently managed passwords can be kept in sync. Existing Supabase magic-link support should remain available as an additional option.

## Firebase project setup

Use the existing Firebase project **adnantahirorg**. Do not create a new project.

1. Firebase Console → Authentication → Sign-in method: enable **Email/Password** and **Google**.
2. Do not enable Phone Authentication.
3. Firebase Project settings → General → Your apps: register a Web app named `ORYN Craft Web` if one does not already exist.
4. Copy the Web app's public config values into the environment variables below.
5. In Google Cloud Console → APIs & Services → Credentials, create:
   - A Web application OAuth client. Add the production origin `https://oryn-craft.pages.dev` and local development origin as authorized JavaScript origins.
   - An Android OAuth client for package `com.oryncraft`. Add the SHA-1 fingerprint(s) of the EAS / Play App Signing certificate(s). Include SHA-256 fingerprints where available.
6. Firebase Authentication → Settings → Authorized domains: add `oryn-craft.pages.dev` and the local development hostname.
7. Configure Firebase email templates for verification and password reset. Firebase's default hosted action handler can process those links.

## Supabase setup

Supabase Auth remains enabled and continues to own its own email/password accounts and sessions.

1. In Supabase Dashboard → Authentication → Sign-in methods / Providers, keep **Email** enabled.
2. Enable **Google** and configure the Google OAuth client credentials used by the Firebase Google flow. This is required because the app exchanges the Google ID token with Supabase Auth as a secondary session for the existing backend.
3. Configure the Supabase Site URL and Redirect URLs for the production web origin and `oryn-craft://auth/callback` (plus any local development URLs).
4. Keep email confirmations enabled if desired; when enabled, users must click the Supabase confirmation link before a Supabase session is issued.
5. Configure SMTP for reliable production confirmation and password-reset delivery.

## Environment variables

```dotenv
# Firebase project: adnantahirorg (public client configuration)
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=

# Google OAuth 2.0 client IDs
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
```

The Firebase `projectId` is pinned in code to `adnantahirorg`. These are public client configuration values, not service-account credentials. Never put a Firebase Admin service-account private key or OAuth client secret in the app.

## Session and backend behavior

- Supabase email/password: creates a Supabase Auth session.
- Firebase email/password: creates/signs into Firebase Auth and also creates/signs into the matching Supabase Auth account/session, allowing existing Supabase RLS and Worker integrations to continue.
- Google: Google OAuth is performed by the Firebase/Google flow; the returned ID token is exchanged independently with Firebase Auth and Supabase Auth.
- Sign-out clears both providers.
- Firebase and Supabase passwords are separately managed credentials. The Firebase email/password reset action sends reset emails from both providers; complete both flows if you want both passwords to remain the same.
- No phone-number or SMS authentication is implemented.

## Verification checklist

Install Expo SDK-compatible dependencies:

```sh
npx expo install firebase @react-native-async-storage/async-storage expo-auth-session expo-crypto expo-web-browser
```

Then run:

```sh
npx expo-doctor
npm run typecheck
npm run web:build
```

Test all of the following on Web and a native Android development/production build:
- Supabase email sign-up, confirmation, sign-in, reset and sign-out.
- Firebase email sign-up, Firebase verification, Supabase backend session creation, sign-in, both password-reset emails and sign-out.
- Firebase Google sign-in/sign-up, with the resulting Supabase session.
- Existing prompt read/write, uploads, community and realtime features after each login type.

Android Google OAuth requires the correct signing SHA-1 and must be tested in a native build, not treated as verified by a Web or Expo Go test.

## Important

The code changes do not automatically enable Firebase or Supabase providers in their dashboards and do not create the OAuth clients. Live sign-in remains pending until the project settings and public client environment variables above are configured.
