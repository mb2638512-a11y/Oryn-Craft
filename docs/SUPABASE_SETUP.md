# ORYN Craft — Supabase data backend setup

Supabase is used for Postgres application data, RLS, Storage/Realtime and Edge Functions. Firebase Authentication is the only sign-in provider.

## Client configuration

Set these public client values in the Web build and Expo app:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT`
- Firebase public config: `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_APP_ID`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; Android additionally needs its own OAuth client ID in the EAS build environment.

Only the Supabase publishable key belongs in client apps. Never expose a Supabase secret/service-role key.

## Firebase Third-Party Auth

Configure Firebase project `adnantahirorg` as a Third-Party Auth provider in Supabase. The app sends Firebase ID tokens to Supabase; it does not call Supabase Auth sign-in methods.

The `firebase-set-role` Edge Function uses the server-side `FIREBASE_SERVICE_ACCOUNT_JSON` secret to assign the required `role: authenticated` claim only after Firebase email verification. Do not commit or paste the Admin private key into the repository or client.

## Internal profile identity

The `firebase_identity_mapping` migration maps Firebase UID strings to stable internal profile UUIDs. The `firebase_profile_identity_decoupling` migration makes application foreign keys reference `public.profiles(id)`, not `auth.users(id)`, so a Firebase-only user can create an app profile without a Supabase Auth account.

## Data security

- Keep RLS enabled on all client-accessible tables.
- Private prompts and versions are owner-only.
- Creator profiles/posts honor visibility and block policies.
- Media upload/download/delete goes through the authenticated Cloudflare Worker.
- Provider secrets stay in server-side secrets, never in `EXPO_PUBLIC_*` variables.
