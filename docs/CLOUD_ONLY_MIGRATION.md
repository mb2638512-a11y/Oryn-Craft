# Cloud-only architecture migration

## Target behavior

- Web and Android use the same Supabase Auth tenant and Postgres project.
- Every prompt draft is stored in `public.prompt_library`; there is no local-only draft mode.
- Publishing a saved prompt calls `publish_library_prompt(uuid)`, which creates or updates its public `creator_posts` record in one database transaction.
- Prompt revisions are stored in `public.prompt_library_versions`.
- Attachments are cloud object references in the prompt row; binary data must be uploaded to the shared media service (Cloudinary or the authenticated Blomp object service), never stored as device-only file URIs.
- Realtime Postgres changes notify both clients to refresh the signed-in user's cloud library.

## Security

Both library tables enforce owner-scoped RLS. The publishing RPC checks `auth.uid()`, locks the user's prompt row, and only publishes that user's content. The app must never ship Supabase service-role, Cloudinary API secret, or Blomp credentials.

## Migration status

The cloud schema, owner-scoped policies, publish RPC, typed service contract and realtime subscription helper are introduced on the `cloud-only` branch.

This is a migration foundation, not yet a completed app conversion. The current App.tsx still contains the legacy SQLite library, local prompt drafts, P2P/AlterSend, Nearby Connections and Stream Lab UI. Those flows must be replaced by the cloud library UI and verified on both platforms before the app can honestly be called cloud-only. Do not delete legacy local data or remove native dependencies until the replacement UI is integrated and the user data migration path has been tested.

## Required completion gates

1. Integrate `src/backend/library.ts` into the main library, draft editor, collections, favorites, history and creative workflow screens.
2. Upload prompt attachments to cloud storage and store durable object references; do not persist local file URIs as cloud media.
3. Provide a one-time, user-confirmed import of existing SQLite prompts, collections, versions and drafts. Never silently wipe local data.
4. Remove P2P, Nearby, device pairing, phone-to-phone file transfer, Stream Lab and background sync UI and native modules.
5. Remove SQLite prompt storage and P2P dependencies only after all app call sites are migrated.
6. Add automated tests for owner isolation, draft CRUD, publish/update, version history, attachment ownership and realtime refresh.
7. Build and test Web and Android from the `testing` branch. Production deployment remains manual and requires explicit release approval.
