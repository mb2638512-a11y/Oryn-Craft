# ORYN Craft — shared Firebase identity and data backend

ORYN Craft Web and Android are two clients of the same application backend. They do not have separate user databases or identity systems.

## Canonical services

- **Firebase Authentication**
  - Sole sign-in provider for Web and Android.
  - Google Sign-In and email/password.
  - Email verification, password reset and Firebase-managed sessions.
  - Firebase UID is the external identity.
- **Supabase project:** `https://whdxuljzodbfeajmbfdt.supabase.co`
  - Postgres application data and migrations.
  - Creator profiles, prompt library, posts, follows, likes, comments, boards, notifications, media metadata and RLS.
  - Firebase Third-Party Auth validates Firebase ID tokens for database/API access.
  - Supabase Auth login/signup/OTP/Google OAuth is not used by the app.
- **Cloudflare media Worker:** `https://oryn-craft-media.oryncraft.workers.dev`
  - Authenticated media API for Cloudinary signing and Blomp S3-compatible object operations.
  - Verifies Firebase ID tokens and requires a verified email.
  - Provider credentials remain in Worker secrets.
- **Cloudflare Pages:** `https://oryn-craft.pages.dev`
  - Hosts the Expo Web export.

## Identity mapping

Existing app data uses UUID profile IDs. Firebase UIDs are strings, so `private.firebase_user_mappings` maps each Firebase UID to a stable `public.profiles.id` UUID.

- `public.get_or_create_app_user_id()` creates the internal profile mapping for a verified Firebase identity.
- `public.current_app_user_id()` resolves the current Firebase UID to its internal profile UUID for RLS.
- App-owned foreign keys reference `public.profiles(id)`, not `auth.users(id)`. This allows Firebase-only users to own app data without creating Supabase Auth accounts.
- Existing UUIDs and creator records are preserved.

## Security boundaries

- Only the Supabase publishable key is shipped in clients.
- Firebase Admin service-account JSON is stored only as the Supabase Edge Function secret `FIREBASE_SERVICE_ACCOUNT_JSON`.
- Never put Supabase secret/service-role keys, Cloudinary API secrets or Blomp credentials in client code, `EXPO_PUBLIC_*` variables or Git.
- Private prompt rows and versions are owner-scoped by RLS.
- Creator profile visibility, blocks and reports are enforced by database policies.
- The media Worker does not accept legacy Supabase Auth access tokens.

## Release flow

Run TypeScript, Web export, Android bundle, Worker syntax and database integration tests. Verify live Firebase sign-in, media operations and cross-client creator workflows before calling a release production-ready. Production deployment remains an explicit release action.
