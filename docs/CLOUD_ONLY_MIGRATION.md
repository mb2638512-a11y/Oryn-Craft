# Cloud-only architecture

## Product behavior

- Web and Android use the same Supabase Auth tenant and Postgres project.
- Prompt drafts, edits, favorites, collections, versions and publication state live in Supabase.
- Saving creates or updates a private cloud draft. Publishing calls `publish_library_prompt(uuid)` and creates or updates the corresponding public `creator_posts` row.
- Prompt attachments upload to the shared Cloudinary service; durable media references are stored with the cloud prompt.
- Realtime Postgres changes notify clients so the same signed-in library stays current on Web and Android.
- Device-to-device P2P, Nearby Connections, QR pairing, AlterSend, Stream Labs and offline library sync are removed from the active app runtime and source modules.

## Current implementation

- `App.tsx` now loads `CloudOnlyApp.tsx`.
- Legacy SQLite prompts and drafts can be imported from the originating Web browser or Android device through the explicit one-time import action. The old local database is not deleted.
- Supabase migration `cloud_only_prompt_library` has been applied to project `whdxuljzodbfeajmbfdt`.
- The cloud library tables have RLS enabled. Anonymous table privileges and anonymous publish execution are revoked; authenticated users receive only the required table and RPC privileges.
- The publish RPC is SECURITY INVOKER and checks `auth.uid()` and row ownership.
- Prompt library changes are included in Supabase Realtime publication.
- Native auth sessions use SecureStore; browser sessions use browser storage. This stores authentication tokens only, not the prompt library.

## Remaining validation

1. Confirm CI TypeScript validation and Android/Web bundle exports pass.
2. Verify email magic-link redirect allow-list includes `oryn-craft://auth/callback` for Android and the deployed Web origin.
3. Test a real signed-in account end-to-end: create draft, edit, attach image/video, publish, update and republish, delete, and verify cross-device realtime sync.
4. Test the Android legacy import with a copy of a real existing database; ensure retries do not duplicate imported records and local files are uploaded before their records are imported.
5. Remove now-unused P2P dependencies from package manifests and lockfile after the current CI checks are green.
6. Sync the verified cloud-only app to `web`, `android`, and `testing` branches. Production release remains manual and requires explicit user instruction.

## Security

- Never ship Supabase service-role/secret keys, Cloudinary API secrets, or Blomp credentials in client code.
- Keep prompt and version rows owner-scoped with RLS.
- Do not grant anonymous access to private prompt tables or the publish RPC.
- Do not silently delete the legacy on-device database during migration.
