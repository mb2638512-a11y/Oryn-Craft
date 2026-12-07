# ORYN Craft — Supabase setup

The Supabase project is provisioned separately from this repository. The app keeps its offline SQLite library and uses Supabase for Postgres, creator/social data, media metadata, Storage, Realtime and Edge Functions. Firebase is the only identity provider.

## Local app configuration

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project's API settings.
3. Install dependencies with `npm install` and run the normal Expo checks/build.

Only the publishable key belongs in the mobile app. Never place a Supabase secret key or legacy service_role key in the app, GitHub, or an `EXPO_PUBLIC_*` variable.

## Backend schema

The initial social schema includes profiles, creator posts, follows, likes, comments, boards, board-post relationships, and notifications. RLS is enabled on every table. The initial policies restrict profile/post edits to their owners and expose only public creator posts to the public feed.

## Authentication

Firebase Authentication is the only identity provider. Configure Firebase as a Third-Party Auth provider in Supabase with project ID `adnantahirorg`. The `firebase-set-role` Edge Function assigns the `role: authenticated` custom claim using a server-side Firebase Admin service account. Store its newly generated JSON only as the Supabase Edge Function secret `FIREBASE_SERVICE_ACCOUNT_JSON`.

The migration `20261207180000_firebase_identity_mapping.sql` preserves existing UUID profile IDs and creator data by mapping Firebase UIDs to internal profile UUIDs. Apply it only after Third-Party Auth and the Edge Function secret are configured. Then update the existing `oryn-craft-media` Worker from `cloudflare/oryn-craft-media/worker.js` so it verifies Firebase tokens and resolves the legacy UUID profile ID before authorizing Blomp/Cloudinary paths. Never enable Supabase email, Google, phone or OTP sign-in in the app.

## Media

The first schema stores media metadata/paths, not file bytes. Keep local media in the existing SQLite library. Public uploads should be added only with per-user Storage policies and upload-size limits; large video hosting should be evaluated separately because the Free plan has a small storage quota.

## Offline behavior

The existing local SQLite library remains the source of truth for offline drafts. Publishing is an explicit action; no local prompt is automatically uploaded.
