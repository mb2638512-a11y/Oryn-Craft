# ORYN Craft

ORYN Craft is a cloud-first prompt and creator workspace. Web and Android share one Supabase backend, one account system, one Postgres database, and the same Cloudinary media service.

## Platforms

- **Web:** Expo + React Native Web, deployed as a single-page app. The web frontend (`WebExperience.tsx`) uses the same dark ORYN branding as the app dashboard — see [Premium UI](docs/PREMIUM_UI.md) and the shared tokens in `src/theme.ts`.
- **Android:** Expo native application (`CloudOnlyApp.tsx`).
- **Backend:** Supabase authentication, database and storage, shared by both platforms.

## Web routing

The web build uses Expo's single-page output. Public routes are handled in `WebExperience.tsx`:

- `/` — landing page with a live interactive demo workspace
- `/auth` — passwordless email authentication
- Authenticated sessions — creator workspace dashboard

Cloudflare Pages must keep SPA fallback enabled so direct visits to `/auth` load the application shell. Web sign-in uses Supabase email OTP magic links; the callback returns to the site root, where Supabase restores the session.

## Branches

- `main` — shared integration branch (web + Android)
- `web` — browser experience and Cloudflare Pages deployment source
- `android` — Android application work

## Cloud-only behavior

- **Save draft:** saves directly to the authenticated user's private cloud library.
- **Publish:** publishes the saved cloud prompt to the shared creator community.
- **Edit:** creates a cloud revision and returns the prompt to private-draft status until it is explicitly republished.
- **Attachments:** images and videos are uploaded to the shared Cloudinary media service; prompt records keep durable cloud references.
- **Realtime:** cloud-library changes are subscribed through Supabase Realtime so Web and Android stay synchronized.
- **Security:** Row Level Security restricts private prompts and versions to their owner. Anonymous access to the private prompt tables and publishing RPC is revoked.

The previous local SQLite library is not used for normal prompt storage. Web and Android include an explicit one-time import action for existing SQLite prompts and drafts. It does not silently delete the old local database. Browser local storage is used only for browser authentication session persistence, not prompt content.

## Creator community

The app includes the shared creator community for public discovery, following, profiles, likes, comments, boards, notifications and creator publishing. Community records and cloud-library records use the same Supabase project.

## Media and cloud services

- Supabase Auth and Postgres: `https://whdxuljzodbfeajmbfdt.supabase.co`
- Shared Cloudflare media Worker: `https://oryn-craft-media.oryncraft.workers.dev`
- Cloudinary media uploads use signed requests from the shared Worker.
- Client configuration uses `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT`.
- Never include service-role keys, Cloudinary API secrets or Blomp credentials in client code.

## Removed from the active app

AlterSend/P2P, Nearby Connections, device pairing, phone-to-phone file sharing, Stream Labs and offline library synchronization have been removed from the active app runtime and their source modules. Cloud sync is the only supported cross-device sharing mechanism.

## Development

```bash
npm install
npm run typecheck
npm run web:dev
npm run android
```

The project uses Expo SDK 56, React Native, TypeScript, Supabase JS and Expo native modules. Production releases are manual; ordinary development pushes do not publish a production build.

## Architecture and migration notes

- [Shared backend architecture](docs/BACKEND_ARCHITECTURE.md)
- [Cloud-only migration and validation status](docs/CLOUD_ONLY_MIGRATION.md)
