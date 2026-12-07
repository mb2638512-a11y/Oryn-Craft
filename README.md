# ORYN Craft

ORYN Craft is a cloud-first prompt and creator workspace for Web and Android. Both clients use one Firebase identity and the same Supabase data backend.

## Repository layout

The monorepo is organized by platform under `apps/`, with shared services under `src/`. See [Repository structure](docs/REPOSITORY_STRUCTURE.md) before adding new screens or integrations.

## Authentication and backend

- **Firebase Authentication is the only sign-in provider** for Web and Android: Google Sign-In, email/password, email verification, password reset and Firebase sessions.
- **Supabase is the application data layer only:** Postgres, profiles, creator posts, prompt library, follows, likes, comments, boards, notifications, media metadata and Realtime.
- Firebase ID tokens are passed to Supabase Third-Party Auth. A private Firebase UID → internal profile UUID mapping preserves existing creator data without requiring Supabase Auth sign-in.
- The app does not use Supabase Auth email, Google, phone, OTP or password-reset flows.
- The Cloudflare media Worker verifies Firebase ID tokens and requires verified email before media operations.

## Cloud-only prompt library

- **Save draft:** saves to the authenticated user's private cloud library.
- **Publish:** publishes the saved cloud prompt to the shared creator community.
- **Edit/version:** keeps cloud revisions and returns edits to private-draft state until republished.
- **Attachments:** images and videos use the shared Cloudflare media Worker with Cloudinary and Blomp S3-compatible storage providers.
- **Realtime:** Supabase Realtime keeps cloud library changes synchronized across Web and Android.
- **Security:** RLS protects private prompts, versions, profiles and creator-owned data.

The app may offer a deliberate one-time import of older on-device prompt data where supported. It must not silently delete a legacy local database.

## Creator community

The platform includes creator profiles, public discovery, publishing, following, likes, comments, boards, notifications, profile visibility, blocking, reporting and creator analytics. These features are implemented in the app/backend; see the release audit and test results before treating any feature as end-to-end verified.

## Cloud services

- Firebase project: `adnantahirorg`
- Supabase project: `https://whdxuljzodbfeajmbfdt.supabase.co`
- Cloudflare media Worker: `https://oryn-craft-media.oryncraft.workers.dev`
- Cloudflare Pages site: `https://oryn-craft.pages.dev`

Client configuration uses `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT`. These are public client configuration values. Never include Firebase Admin private keys, Supabase secret/service-role keys, Cloudinary secrets or Blomp credentials in client code.

## Development

```bash
npm install
npm run typecheck
npm run web:dev
npm run android
```

The project uses Expo SDK 56, React Native, TypeScript, Firebase JS SDK and Supabase JS. Production release is manual and must be validated before publication.

## Architecture and release notes

- [Landing and authentication UX architecture](docs/LANDING_AUTH_UX_ARCHITECTURE.md)
- [Shared backend architecture](docs/BACKEND_ARCHITECTURE.md)
- [Firebase-only migration and validation](docs/CLOUD_ONLY_MIGRATION.md)
- [Supabase setup](docs/SUPABASE_SETUP.md)
- [Legacy transfer/offline-sync status](docs/TRANSFER_MODES.md)

## Web production (Cloudflare Pages)

- **Project:** `oryn-craft` — https://oryn-craft.pages.dev
- **Production branch:** `firebase-auth-provider-separation` (do not change)
- **Web frontend:** `WebExperience.tsx` — dark premium landing with a live
  interactive demo workspace, Firebase email/password + Google sign-in
  (production auth preserved), and a dashboard shell that embeds the
  shared `CloudOnlyApp`. Routes: `/` landing, `/auth` sign-in.
- **Branding:** one design system for web, Android and main in
  `src/theme.ts` (see `docs/PREMIUM_UI.md`).
- Pushes to the production branch trigger the Cloudflare Pages build
  automatically when Git integration is enabled.
