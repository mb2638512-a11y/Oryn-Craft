# ORYN Craft authentication: Firebase + Supabase

ORYN Craft supports Firebase Authentication and Supabase Auth as separate identity providers on Web and Android.

## Provider behavior

| Method | Firebase Auth | Supabase Auth |
|---|---:|---:|
| Email/password sign-up | Yes | Yes |
| Email/password sign-in | Yes | Yes |
| Email verification | Yes | Yes |
| Password reset | Yes | Yes |
| Google sign-in/sign-up | Yes — Firebase only | No |
| Phone/SMS | No | No |

Google sign-in is authenticated only by Firebase. The app does not exchange Google credentials with Supabase Auth and does not require the Supabase Google provider. For Firebase-authenticated users, the Supabase client forwards the Firebase ID token using Supabase Third-Party Auth so existing database, storage and realtime policies can authorize that identity. Supabase email/password users continue using their normal Supabase Auth session. Firebase and Supabase email/password accounts are independent and are not automatically synchronized.

## Firebase project setup

Use the existing Firebase project adnantahirorg. Do not create a new project.

1. Firebase Console → Authentication → Sign-in method: enable Email/Password and Google.
2. Do not enable Phone Authentication.
3. Firebase Project settings → General → Your apps: register a Web app named ORYN Craft Web if one does not already exist.
4. Copy the Web app config values into the EXPO_PUBLIC_FIREBASE_* environment variables below.
5. Firebase Authentication → Settings → Authorized domains: add the production web hostname and local development hostname.
6. In Google Cloud Console → APIs & Services → Credentials, create an Android OAuth client for package com.oryncraft. Add the SHA-1 fingerprint(s) for the Android signing certificate(s). The Expo Android ID-token flow also needs the Web OAuth client ID.
7. Configure Firebase email verification and password-reset templates.

For Web, the app uses Firebase signInWithPopup with the Google provider configured in Firebase. For Android, the app obtains a Google ID token through Expo Auth Session and verifies it with Firebase using signInWithCredential.

## Supabase setup

Supabase Auth remains available independently for email/password users.

1. Keep Supabase Auth Email enabled.
2. Do not enable/configure Google under Supabase Auth providers.
3. In Supabase Dashboard → Authentication → Third-Party Auth, add Firebase and set the Firebase project ID to adnantahirorg.
4. Ensure the Firebase UID is the identity expected by your RLS policies. Review existing policies before production rollout; policies that assume Supabase Auth users were provisioned by email may need adjustment.
5. Configure Supabase Site URL and Redirect URLs for the production web origin and oryn-craft://auth/callback for Supabase email confirmation/recovery links.
6. Configure SMTP for reliable production confirmation and password-reset delivery.

## Environment variables

    EXPO_PUBLIC_FIREBASE_API_KEY=
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
    EXPO_PUBLIC_FIREBASE_APP_ID=
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=

The Firebase project ID is pinned in code to adnantahirorg. These are public client configuration values, not service-account credentials. Never put a Firebase Admin service-account private key or OAuth client secret in the app.

## Session and backend behavior

- Firebase email/password and Google sign-in are managed by Firebase Auth.
- Supabase email/password sign-in/sign-up is independent and remains managed by Supabase Auth.
- When a Firebase user is signed in, the Supabase client sends that Firebase user's ID token as the third-party access token. This requires Firebase to be configured under Supabase Third-Party Auth.
- When no Firebase user is active, Supabase JS uses its own Supabase Auth session.
- Sign-out clears both providers.
- Firebase password reset sends only a Firebase reset email. Supabase password reset sends only a Supabase reset email.
- No phone-number or SMS authentication is implemented.

## Verification checklist

Run:

    npx expo-doctor
    npm run typecheck
    npm run web:build

Test on Web and a native Android build:
- Firebase email sign-up, verification, sign-in, reset and sign-out.
- Firebase Google sign-in/sign-up and Supabase RLS-backed reads/writes using the Firebase third-party token.
- Supabase email sign-up, confirmation, sign-in, reset and sign-out.
- Existing prompt read/write, uploads, community and realtime features after each login type.

Android Google OAuth requires the correct signing SHA-1 and must be tested in a native build. Web popup sign-in must be tested on the production authorized domain.

## Important

Code changes do not automatically enable Firebase providers, configure Supabase Third-Party Auth or add environment variables. Live sign-in remains pending until those dashboard settings and client configuration values are completed.
