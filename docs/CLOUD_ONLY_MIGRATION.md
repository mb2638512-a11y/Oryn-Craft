# ORYN Craft — Firebase-only identity and cloud data

## Product behavior

- Firebase Authentication is the only identity provider for Web and Android.
- Supabase stores application data only: profiles, creator posts, cloud prompt drafts/versions, follows, likes, comments, boards, notifications and media metadata.
- Firebase ID tokens are validated by Supabase Third-Party Auth.
- A private Firebase UID → profile UUID mapping preserves existing UUID-based creator records.
- Cloud prompt drafts, edits, favorites, collections, versions and publication state live in Supabase.
- Prompt attachments use the shared Cloudflare media Worker; media provider credentials remain server-side.
- Realtime Postgres changes keep the shared cloud library synchronized.

## Applied backend changes

- Firebase identity mapping migration applied.
- App foreign keys were detached from `auth.users` and repointed to `public.profiles(id)`, preserving existing UUIDs and delete behavior. This is required because new Firebase-only users do not have Supabase Auth rows.
- Creator analytics RPC wrappers now execute the private implementations with the required owner privileges; the private functions still validate current Firebase identity, post visibility and ownership.
- `firebase-set-role` Edge Function v2 is deployed with a verified-email guard.
- Cloudflare `oryn-craft-media` Worker is deployed with Firebase-only token validation and verified-email enforcement.
- RLS policies use `public.current_app_user_id()` to resolve the Firebase UID to the internal UUID.

## Automated database test

`supabase/tests/creator_social_e2e.sql` runs transactionally and rolls back its synthetic records. It verifies new Firebase profile creation without an `auth.users` row, UID mapping, cloud prompt privacy/version/publish, public/private posts, follows, likes, comments, boards, notifications, block/unblock, analytics and self-follow protection.

## Remaining release validation

1. Verify real Google and email/password sign-in on Web and Android.
2. Verify email verification and password reset on real inboxes.
3. Confirm Android EAS SHA-1/SHA-256 fingerprints and Google OAuth client IDs.
4. Test actual image/video upload, download and delete through the production Worker using a verified Firebase account.
5. Test profile edits, creator publishing, following, comments, boards, notifications and Realtime across two real client sessions.
6. Confirm production Pages build and route behavior.

A successful database transaction or build does not substitute for real-device and live-provider testing.
