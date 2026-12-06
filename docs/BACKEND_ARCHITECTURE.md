# ORYN Craft — one shared backend

ORYN Craft Web and ORYN Craft Android are two clients of the same backend deployment. They are not separate products with separate user databases.

## Canonical services

- **Supabase project:** `https://whdxuljzodbfeajmbfdt.supabase.co`
  - One Auth tenant and user identity space
  - One Postgres database and one migration history
  - One set of Row Level Security (RLS) policies
  - Shared creator profiles, posts, follows, likes, comments, boards, notifications, analytics and media ownership records
- **Cloudflare media Worker:** `https://oryn-craft-media.oryncraft.workers.dev`
  - One authenticated media API used by both clients
  - Cloudinary signing and private Blomp S3-compatible object operations
  - Provider credentials stay in Worker secrets, never in either client
- **Client configuration:** both clients use the same `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT` names from the shared `.env.example`.

## Client boundaries

- `main` is the canonical source for shared backend contracts, Supabase migrations, RLS policies, generated database types and service integrations.
- `web` contains browser UI, routing, web build configuration and browser-specific adapters. It must not introduce a second backend, Supabase project, database schema or auth tenant.
- `android` contains native UI, Android-specific adapters and a one-time legacy SQLite import only. Normal prompt storage and cross-device synchronization are cloud-only; no P2P or Nearby device transport is supported.
- Both clients import shared services from `src/backend/` and target the same Supabase and Cloudflare endpoints.

## Data and account behavior

Signing in with the same ORYN Craft account on Web and Android accesses the same server-side identity and cloud records. A profile, public creator post, follow, like, comment, board or cloud media ownership record created on one client is visible to the other client when allowed by the same RLS rules.

Prompt drafts, edits, favorites, collections, versions and publication state are stored in the shared Supabase database. Saving a draft is a cloud write; publishing promotes that cloud prompt into the public creator community. Browser local storage or Android SecureStore is used only to persist authentication sessions, not prompt content. Existing Android SQLite data can be imported once through an explicit migration action; the legacy database is not silently erased.

## Security rules

- Only the Supabase publishable key may be shipped in clients.
- Never add Supabase secret/service-role keys, Cloudinary API secrets or Blomp credentials to client code, `EXPO_PUBLIC_*` variables or Git.
- Every client-facing table must retain appropriate RLS policies.
- Sensitive media operations must pass through the authenticated Cloudflare Worker or an explicitly authorized Supabase policy.

## Change and release flow

Implement shared backend/schema changes on `main` first. Review and merge those changes into both `web` and `android` so the clients consume the same contracts. Run web and Android validation independently. Production builds/releases remain manual and happen only when explicitly requested.
