# ORYN Craft

A premium, offline-first Android prompt manager with an optional Supabase-powered creator community. Your private library and drafts remain on-device until you explicitly publish them.

## Shared cloud backend (Web + Android)

ORYN Craft Web and Android use **one shared backend deployment**: the same Supabase Auth tenant, Postgres database, RLS policies, schema/migrations and authenticated Cloudflare media Worker. Sign in with the same account on either client to access the same cloud creator data. The private offline prompt library remains local to each device until the user explicitly publishes/uploads content.

Backend architecture, client boundaries, configuration and security rules are documented in [docs/BACKEND_ARCHITECTURE.md](docs/BACKEND_ARCHITECTURE.md). Both clients use the shared `src/backend/` services and the same `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT` configuration. No second backend or database is to be created for either platform.

## Features
- Dark mobile workspace: Library, Saved, Templates and Settings
- Local SQLite storage with automatic migrations for existing installations
- Create, edit, duplicate, favourite, delete and search prompts
- Built-in categories plus user-created custom categories
- Named collections/projects for organizing prompts by client, product or workflow
- Collection filters and collection-aware backup/restore
- Long-press multi-select with bulk favourite and bulk delete
- Tags, tag filters, newest/A–Z/most-used sorting
- Attach multiple images and videos to a prompt
- Selected media is copied into the app's private document storage, so it survives app restarts
- Image previews, fullscreen image viewing and local video playback with native fullscreen controls
- One-tap copy, copy with title, copy as Markdown, native share sheet, and interactive "Use prompt" workflow
- Fill `{{variables}}` with values, preview the completed prompt, copy it or save it as a customized prompt
- Local usage tracking, prompt version history, starter templates and JSON backup export/import

## Creative workspace

- **Moodboard Studio:** select saved image/video prompts and save the selection as a reusable local collection. A local creative-direction brief can be assembled from selected prompt titles, categories and tags, then edited and copied into an external AI tool. This is a structured prompt brief, not an on-device AI image-generation service.
- **Similar Visual Discovery:** prompt detail pages rank related library items using shared tags, category and project collection. Matching is local metadata-based; it does not claim image-embedding or cloud visual-search capabilities.
- **Prompt Workflow Builder:** select existing prompts in execution order, save a named multi-stage workflow to SQLite, reopen it later, and copy the combined stage-by-stage handoff brief to the clipboard.
- **Creator Portfolio:** curate selected prompts and export a styled, shareable HTML portfolio using the Android share sheet. The export includes prompt text, tags and attachment counts; original media files are not embedded or uploaded.
- These tools work offline and reuse the existing prompt library. No public profile hosting, remote AI service, or automatic image/video generation is implied.

## Creative Studio & API Hub

- A dedicated Creative Studio is available from the main navigation.
- Upload or crop a reference image, select a connected vision model, and request structured image analysis that returns editable JSON, a generation prompt and a negative prompt.
- Copy the JSON/prompt independently, edit both outputs, export JSON through the Android share sheet, and save a generated prompt (with its reference image) into the local ORYN library.
- API Hub connection options: OpenAI, OpenRouter, Google Gemini, Anthropic, NVIDIA NIM, Ollama / LM Studio, and custom OpenAI-compatible endpoints.
- Model catalogs can be synced from provider endpoints. The app caches up to 120 model IDs per provider; image-input capability depends on the selected model and provider account.
- API keys are stored separately with Expo SecureStore. Provider metadata and model lists are stored in the app's private document directory. Removing a connection deletes its stored key.
- Image bytes are sent to the provider selected by the user when analysis is run. The app does not claim that an image's original hidden prompt, seed, camera settings or metadata can always be recovered; analysis is a reconstruction from visible content.
- Local Ollama/LM Studio access requires a reachable HTTP endpoint. On Android, `localhost` refers to the phone itself; a PC-hosted model usually needs the PC's LAN address and a network that permits access.
- Provider model-list endpoints and vision request formats vary. A provider may restrict model discovery, and not every returned model accepts images; users should choose a vision-capable model.

## Backup, selective export and phone-to-phone restore
- A visual Export Library flow offers selected prompts, one category, or the entire library.
- Choose whether to include image/video attachments and prompt version history. Media-inclusive backups can be large.
- Create a portable, versioned ORYN Craft JSON backup with an export ID, app/package metadata, prompt/media/version counts and export options; use the Android share sheet to save it or send it to another device.
- Export a readable Markdown file when you only need prompt text for notes or sharing.
- Import validates the selected JSON structure and prompt fields, then opens a preview before changing the library. Duplicate detection includes duplicates within the incoming file as well as prompts already on this phone.
- Choose to skip matching duplicates or import everything. Matching uses title, body, and category.
- Import restores prompt content, available media, categories, collections, usage metadata, and version history inside a SQLite transaction. Invalid records and unavailable media are reported; the current library is never cleared.
- Older JSON prompt backups remain supported. Imported data is additive; existing library content is not automatically erased. Duplicate skipping is the safe default.
- Keep enough free storage for media-heavy backups and transfer them using a trusted method. Export reports media files that were missing from local storage.


## Library Connect (AlterSend P2P)
- Connect two Android phones using a temporary 64-character join code or QR; pair trusted devices with an explicit approval prompt and manage/forget paired devices.\n- Share a snapshot of the full library or the prompts currently selected in the Library.\n- Choose whether to include image/video attachments and version history, and whether the recipient may import prompts.\n- Receive a snapshot into a separate preview; select one, several, or all prompts to import into the recipient's own SQLite library.\n- Duplicate handling supports skip or import anyway. Imported media is copied into the recipient's private storage.\n- The transport uses the pinned AlterSend Bare worklet, Hyperswarm discovery and Noise-encrypted peer connections. Direct connectivity depends on network/NAT conditions; relay fallback is not enabled by default.\n- Incoming offers show file names and approximate total size before receipt; received library manifests are validated before the import review screen opens.
- Send preflight checks selected files still exist, are regular files, and do not contain duplicate names before offering them to the peer.
- This is snapshot-based sharing, not continuous live sync. The current AlterSend integration does not expose the authenticated message/event channel required for real-time library streams. Stream policy code is not a live stream transport. In-app view-only hides import actions but cannot prevent copying or screenshots of data already delivered to a device.\n\n## Cloud media (Cloudinary + Supabase + Cloudflare Workers)

- Creator avatars, cover images and published post attachments upload to Cloudinary; media bytes are not stored in Postgres.
- A Cloudflare Worker named `oryn-craft-media` validates the signed-in Supabase user, issues short-lived Cloudinary upload signatures and restricts deletion to the authenticated user's `oryn-craft/<user-id>/...` namespace.
- Supabase stores media ownership, Cloudinary public IDs, delivery URLs, content type, dimensions, duration and byte counts in `public.media_assets`. Row Level Security limits these records to their owner.
- Existing Supabase Storage media paths remain readable and the cleanup helper supports legacy owner-scoped paths.
- Cloudinary free-plan limits apply (including 10 MB maximum image and 100 MB maximum video upload size on the connected account at the time this integration was prepared).

### One-time Cloudinary Worker configuration

The Worker script is deployed to Cloudflare as `oryn-craft-media`, and the account workers.dev subdomain is `oryncraft`. Its app endpoint is:

`https://oryn-craft-media.oryncraft.workers.dev`

In Cloudinary Console → **Dashboard**, copy the account's **Cloud name**, **API Key**, and **API Secret**. In Cloudflare Dashboard → **Workers & Pages** → **oryn-craft-media** → **Settings** → **Variables and Secrets**, add:

- `CLOUDINARY_CLOUD_NAME` — plain-text variable
- `CLOUDINARY_API_KEY` — plain-text variable
- `CLOUDINARY_API_SECRET` — secret (never put this in the mobile app or GitHub)

The Worker already has the Supabase project URL and publishable key as non-secret bindings. Do not add a Supabase service-role key. After adding the three Cloudinary values, visit `/health` on the Worker URL and confirm `configured: true`. The app calls this Worker automatically; no endpoint override is required. If using a custom Worker URL, set `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT` at build time.

### Blomp S3-compatible private object storage

The same Worker now supports Blomp's S3-compatible endpoint using path-style addressing. The Blomp endpoint, region, bucket identifier and access credentials are stored only as Cloudflare Worker secrets; never add them to app environment variables, GitHub, or source files.

- Worker routes: `POST /s3/multipart/initiate`, `/s3/multipart/part`, `/s3/multipart/complete`, `/s3/multipart/abort`, `POST /s3/download`, `DELETE /s3/objects`, authenticated `GET /s3/check`, and `GET /s3/list` (owner-prefix object listing).
- App backend exports `checkBlompStorage`, `uploadBlompFile`, `getBlompDownloadUrl`, and reuses `deleteCreatorMedia` for `blomp:` object references.
- Uploads are private and keyed under `oryn-craft/<Supabase-user-id>/...`; the Worker validates the Supabase JWT and prevents cross-user reads/deletes.
- The Settings screen includes a Blomp Storage Manager with connection status, indexed file list, quota meter, upload progress, download/share and delete actions.
- Large uploads use 8 MiB S3 multipart chunks with up to three retries per part. Completed-part ETags and upload IDs are stored in Expo SecureStore so an interrupted upload can be resumed after selecting the same file again. The app reads the selected local file in 8 MiB file-range chunks to avoid loading the entire file into memory.
- Multipart upload follows S3 limits (up to 10,000 parts; 8 MiB parts in this client). The account itself remains limited to its 40 GB allocation; no storage provider can make this bucket unlimited. A single upload's practical ceiling is the remaining bucket capacity and Blomp's own account/API limits.
- Blomp is an additional private object store, not a replacement for Cloudinary's image/video delivery. Existing public creator images/videos continue using Cloudinary.
- Live bucket acceptance, upload/download/delete and resume behavior still require an authenticated app session and a real test file. Worker deployment and secret presence alone do not prove that Blomp accepts the credentials or multipart API.

## Android install and updates
Open **Settings → App updates → Check for updates** to reach the latest GitHub Release, then install its APK. Android replaces the installed app in place when the package ID and signing certificate match and the new `versionCode` is higher. This preserves app-private data; it does not require manual uninstall/reinstall.

For reliable in-place updates, the release workflow requires a persistent signing keystore:
1. Generate a dedicated **debug/testing-only** keystore and base64-encode the file.
2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Name it `DEBUG_KEYSTORE_BASE64` and set its value to the keystore's base64 text. Keep this same key for every future release. Never publish a production signing key or reuse this testing key for Play Store production.
4. Create and push a version tag, for example `v1.0.4`. The workflow builds a signed APK and attaches it to a prerelease on GitHub Releases.

The release workflow is intentionally blocked until the persistent signing secret is configured. This prevents publishing APKs with changing signatures that cannot update an existing installation. For each future update, increase both `expo.version` and `expo.android.versionCode` in `app.json`, then push the matching `vX.Y.Z` tag.

## Development
```bash
npm install
npx expo start
npm run typecheck
```

## CI and builds
GitHub Actions checks the pinned AlterSend submodule, builds its drive/core packages, packs the Android Bare worklet, links native addons, then runs Expo Doctor and TypeScript checks. Android APK workflows include the same P2P preparation. The **Android APK** workflow creates a short-term debug APK artifact. The **Android Release** workflow creates a signed APK attached to a GitHub prerelease after the persistent signing secret is configured.

The app now requires Android 10 (API 29) or newer because the pinned AlterSend native dependency declares minSdk 28. No physical-device test has been completed yet. On-device checks are still required for SQLite migrations, collection filtering, bulk actions, version restore, media permissions, fullscreen image viewing, local video playback and file cleanup.


## Android downloads

**Build #254 passed** — Android 9 Lite APK, Android 10–16 Full APK, and Play Store AAB were built and verified (target SDK 36).

- [Download Android 9 Lite APK (ZIP, 43.1 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15940043567) — Android 9+, P2P disabled.
- [Download Android 10+ Full APK (ZIP, 133 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15939813954) — Android 10+, AlterSend/P2P enabled.
- [Download Play Store AAB (ZIP, 162.8 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15940256777) — Android 10+ Full.

Extract the downloaded ZIP to get the APK or AAB file. GitHub Actions artifacts expire on **4 January 2027**.
[Open the Downloads folder on the `android-downloads` branch](https://github.com/mb2638512-a11y/Oryn-Craft/tree/android-downloads/Downloads) · [View successful build #254](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559)


## Supabase creator community

ORYN Craft includes an optional creator account and community hub backed by Supabase. The app is configured for the ORYN-Craft project using a client-safe publishable key. Never add a Supabase secret or service-role key to the mobile app.

- Email/password registration and login, email verification callback, password recovery, and password update.
- Phone OTP UI (requires an SMS provider configured in Supabase; SMS delivery may incur provider charges).
- Google OAuth launch and deep-link callback (requires Google OAuth credentials/provider setup in Supabase and valid Android SHA-1 client configuration).
- Public Discover and Following feeds with stable pagination, pull-to-refresh, browsable creator profiles, Follow/Unfollow, and a dedicated My Posts view for public, unlisted, and private posts.
- Creator publishing/editing/deletion, likes, comments, boards, and activity notifications with bulk mark-as-read; profile fields and comment length are validated.
- Persistent app top bar with a top-right creator avatar shortcut that opens the user's profile dashboard; profile photo upload (JPG/PNG/WebP), creator stats, My Posts, Boards and Notifications shortcuts.
- Explicit publishing from the local library; private local prompts are not automatically synchronized.
- Public creator media is uploaded to the `creator-media` bucket (25 MB per file; JPEG, PNG, WebP, GIF, MP4 and WebM). Private posts do not upload attached local media; changing an existing post to private removes its uploaded public media.

### Auth provider setup

Open Supabase Dashboard → Authentication → Providers:
1. Confirm Email provider is enabled and configure the email confirmation template/redirect allow list for `oryn-craft://auth/callback`.
2. To enable Google, configure Google OAuth Client IDs in Google Cloud and Supabase. Add local and production Android signing SHA-1 fingerprints to the Android OAuth client.
3. Phone OTP requires a supported SMS provider and its credentials; it is not guaranteed to be free.

The app's Expo scheme already includes `oryn-craft`. Rebuild the native Android app after any native configuration changes.

### Future authentication reminder — Firebase

- Project owner requested a later reminder to evaluate **Firebase Phone Authentication** and **Firebase Google Sign-In**.
- These Firebase methods are **not implemented or configured** in the current build. The live app auth path remains Supabase Auth as described above.
- Before implementation, decide whether Firebase replaces Supabase Auth or is linked as an identity provider. Preserve existing Supabase user IDs, creator profiles and social data; plan account linking and duplicate-account recovery.
- Configure Firebase Android app IDs and signing SHA-1/SHA-256 fingerprints, OAuth clients and redirect/deep-link handling. Test phone OTP delivery and document any SMS costs; do not assume it is free.
- Revisit this checklist during the next authentication-provider setup pass before release.



### Creator post analytics

- **Views** count unique signed-in accounts that explicitly open a post using **View**. Reopening the same post from the same account does not inflate the view count; the author's own views are excluded.
- **Copies** count successful uses of the in-app **Copy prompt** action by other signed-in accounts. The author's own copies are excluded.
- **Copied by** counts distinct signed-in accounts that copied the prompt at least once.
- Counts are aggregated by public SECURITY INVOKER RPC wrappers over privileged functions in the non-exposed `private` schema; raw view/copy event rows are not exposed to other users. Anonymous visitors and copying through external/manual methods are not counted.
- Supabase Security Advisor returned zero findings at warning severity or above after moving the privileged analytics implementation out of the exposed API schema.


### Verification and testing

- GitHub Actions validates TypeScript, builds/links the Android P2P native addons, and exports the Android JavaScript bundle. [Latest successful Android/community validation](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47682590313).
- Run the rollback-safe database integration test in a disposable Supabase database with a database-owner role: `supabase/tests/creator_social_e2e.sql`. It creates synthetic users inside a transaction and rolls all test data back.
- The database test covers RLS isolation, public/private post visibility, follow/like/comment actions, notification triggers, boards, analytics, creator self-view/copy exclusion and self-follow protection.
- A real email inbox, Google OAuth credentials, an SMS provider and physical Android devices are still required to complete provider-level and device-level acceptance testing.


## Platform branches and release automation

- `main` is the single source of truth for shared ORYN Craft application code.
- `web` and `android` are platform mirror branches. On every push to `main`, GitHub Actions synchronizes both branches to the exact same source commit.
- The Web workflow exports the Expo browser build and uploads it as a downloadable Actions artifact.
- The Android workflow builds an ARM64 APK and publishes a prerelease download. Its Android package ID remains `com.oryncraft`; the workflow increments `versionCode` on each build so a compatible update can replace the installed version.
- With the same Android signing certificate, installing a newer APK updates the existing app in place and normally preserves its local data. Android still requires user confirmation for sideloaded APK installation; silent installation is not available to an ordinary app.
- Do not develop independent product changes directly on `web` or `android`. Merge shared changes into `main`; the platform branches are mirrors and may be force-synchronized.
- Current CI and device acceptance checks must pass before promoting the current draft project into `main`.

- Android release publishing requires one persistent private keystore. Configure repository Actions secrets `ORYN_ANDROID_KEYSTORE_BASE64`, `ORYN_ANDROID_KEYSTORE_PASSWORD`, `ORYN_ANDROID_KEY_ALIAS` and `ORYN_ANDROID_KEY_PASSWORD`. Never commit the keystore or paste its passwords into source files. Without these secrets the workflow produces a test APK artifact only and deliberately skips publishing a user update release.
