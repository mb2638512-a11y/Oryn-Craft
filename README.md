# ORYN Craft

A cloud-first creative workspace for saving prompts, organising collections, attaching references and sharing selected work with a creator community.

## Platforms

- **Web:** Expo + React Native Web, deployed as a single-page app
- **Android:** Expo native application
- **Backend:** Supabase authentication, database and storage

## Local development

```bash
npm install
npm run web
```

Create a `.env` file from `.env.example` before starting the app.

## Quality checks

```bash
npm run typecheck
npm run web:build
```

## Web routing

The web build uses Expo's single-page output. Public routes are handled in `WebExperience.tsx`:

- `/` — landing page
- `/auth` — passwordless email authentication
- Authenticated sessions — creator workspace

Cloudflare Pages must keep SPA fallback enabled so direct visits to `/auth` load the application shell.

## Authentication

Web sign-in uses Supabase email OTP magic links with PKCE. The callback returns to the site root, where Supabase restores the session from the URL and browser storage.

## Branches

- `web` — browser experience and Cloudflare Pages deployment source
- `android` — Android application work
- `main` — shared integration branch
