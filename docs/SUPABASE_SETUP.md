# ORYN Craft — Supabase setup

The Supabase project is provisioned separately from this repository. The app keeps its offline SQLite library and uses Supabase for accounts and creator/social data.

## Local app configuration

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project's API settings.
3. Install dependencies with `npm install` and run the normal Expo checks/build.

Only the publishable key belongs in the mobile app. Never place a Supabase secret key or legacy service_role key in the app, GitHub, or an `EXPO_PUBLIC_*` variable.

## Backend schema

The initial social schema includes profiles, creator posts, follows, likes, comments, boards, board-post relationships, and notifications. RLS is enabled on every table. The initial policies restrict profile/post edits to their owners and expose only public creator posts to the public feed.

## Authentication

Email/password sign-up and sign-in helpers are in `src/backend/auth.ts`. The app must add the account UI and handle email-confirmation deep links before production release. Google sign-in requires configuring the Google provider and native OAuth/deep-link settings in Supabase.

## Media

The first schema stores media metadata/paths, not file bytes. Keep local media in the existing SQLite library. Public uploads should be added only with per-user Storage policies and upload-size limits; large video hosting should be evaluated separately because the Free plan has a small storage quota.

## Offline behavior

The existing local SQLite library remains the source of truth for offline drafts. Publishing is an explicit action; no local prompt is automatically uploaded.
