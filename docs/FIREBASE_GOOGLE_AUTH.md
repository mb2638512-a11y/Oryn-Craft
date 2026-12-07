# ORYN Craft authentication: Firebase + Supabase

ORYN Craft uses Firebase Authentication as its only identity provider on Web and Android. Supabase is used only for Postgres, Storage, Realtime and Edge Functions.

## Provider behavior

| Method | Firebase Auth | Supabase Auth |
|---|---:|---:|
| Email/password sign-up | Yes | No |
| Email/password sign-in | Yes | No |
| Email verification | Yes | No |
| Password reset | Yes | No |
| Google sign-in/sign-up | Yes — Firebase only | No |
| Phone/SMS | No | No |

Google and email/password sign-in are authenticated only by Firebase. Supabase Auth methods are not used by the app. Firebase ID tokens are forwarded to Supabase through Third-Party Auth. Existing UUID-based creator records are preserved through a private Firebase-UID-to-profile-UUID mapping table.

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

Supabase Auth is not used by ORYN Craft clients. Supabase's Data API still uses Firebase Third-Party Auth.

1. Keep Supabase Auth Email enabled.
2. Do not enable/configure Google under Supabase Auth providers.
3. In Supabase Dashboard → Authentication → Third-Party Auth, add Firebase and set the Firebase project ID to adnantahirorg.
4. Deploy the `firebase-set-role` Edge Function from `supabase/functions/firebase-set-role/index.ts` (it is deployed to the connected project). It verifies the Firebase ID token itself, so Supabase JWT verification is disabled only for this endpoint.
5. In Supabase Dashboard → Edge Functions → Secrets, add `FIREBASE_SERVICE_ACCOUNT_JSON` with a newly generated Firebase Admin service-account JSON. Do not reuse a service-account key that has ever been pasted into chat or committed to a repository. Never put this key in Expo variables or GitHub.
6. Apply migration `20261207180000_firebase_identity_mapping.sql` only after the Third-Party Auth integration and Edge Function secret are configured. It preserves UUID records and rewrites existing RLS policies to resolve Firebase UIDs through the private mapping.
7. Update the Cloudflare Worker `oryn-craft-media` from `cloudflare/oryn-craft-media/worker.js` after the Supabase mapping migration is applied. It verifies Firebase ID tokens and resolves the mapped profile UUID so existing Blomp/Cloudinary object paths remain valid.
8. Configure Firebase authorized domains and the Google OAuth clients. Android OAuth needs the SHA-1 for the exact EAS signing keystore.

## Environment variables

    EXPO_PUBLIC_FIREBASE_API_KEY=
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
    EXPO_PUBLIC_FIREBASE_APP_ID=
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=

The Firebase project ID is pinned in code to adnantahirorg. These are public client configuration values, not service-account credentials. Never put a Firebase Admin service-account private key or OAuth client secret in the app.

## Session and backend behavior

- Firebase manages signup, sign-in, email verification, password reset, Google sign-in and sign-out.
- The `firebase-set-role` Edge Function assigns the `role: authenticated` Firebase custom claim after verifying the caller's ID token with Firebase.
- The Supabase client forwards Firebase ID tokens through the `accessToken` callback and does not persist a Supabase Auth session.
- `get_or_create_app_user_id()` maps the Firebase UID to an existing internal UUID when a verified email matches a legacy Supabase user; otherwise it creates a new profile UUID.
- RLS uses `current_app_user_id()` to preserve the existing UUID-based schema and creator content.
- Email/password users must verify their email before the app exposes creator data. Google accounts use Firebase's verified provider identity.
- No phone-number or SMS authentication is implemented.

## Verification checklist

Run:

    npx expo-doctor
    npm run typecheck
    npm run web:build

Test on Web and a native Android build:
- Firebase email sign-up, verification, sign-in, reset and sign-out.
- Firebase Google sign-in/sign-up and Supabase RLS-backed reads/writes using the Firebase third-party token.
- Existing prompt read/write, uploads, community and realtime features after each login type.

Android Google OAuth requires the correct signing SHA-1 and must be tested in a native build. Web popup sign-in must be tested on the production authorized domain.

## Important

Code changes do not automatically enable Firebase providers, configure Supabase Third-Party Auth, add the Firebase Admin secret or add the Android signing SHA-1. The identity mapping migration and Cloudflare media Worker update are intentionally not applied to production until the dashboard prerequisites are ready.
