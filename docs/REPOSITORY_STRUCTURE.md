# Repository structure

ORYN Craft is a single Expo/React Native monorepo with two platform experiences and shared application services.

```text
.
├── App.tsx                         # Stable Expo entry point / platform switch
├── apps/
│   ├── android/CloudOnlyApp.tsx     # Android/native signed-in experience
│   └── web/WebExperience.tsx       # Web landing, auth and dashboard shell
├── src/
│   ├── backend/                    # Shared Firebase identity + Supabase data + media APIs
│   ├── creative/                   # Creative Studio and provider integrations
│   ├── theme/                      # Shared theme provider and controls
│   └── theme.ts                    # Shared design tokens and categories
├── supabase/
│   ├── migrations/                 # Ordered database migrations
│   ├── functions/                  # Edge Functions
│   └── tests/                      # Database/security tests
├── cloudflare/
│   └── oryn-craft-media/           # Media Worker (Cloudinary / object storage)
├── assets/                         # Brand and app assets
├── public/                         # Static web assets and headers
├── docs/                           # Architecture, setup and release runbooks
├── releases/                       # Release notes and install guidance
└── .github/workflows/              # Typecheck, web, Android and release CI
```

## Platform boundaries

- `apps/android` owns the Android/native screen composition. It may use Expo native modules, but shared data access must stay in `src/backend`.
- `apps/web` owns browser routing, responsive landing/auth/dashboard composition and web-only interactions.
- `App.tsx` is intentionally thin: it selects the platform experience and provides the shared theme context.
- Root `CloudOnlyApp.tsx` and `WebExperience.tsx` remain compatibility re-exports for existing imports and automation. New code should import from `apps/android` or `apps/web`.
- `src/backend` is the single client-side integration layer. Do not duplicate Firebase, Supabase, or media-worker clients inside platform folders.
- Database schema changes belong in timestamped `supabase/migrations`; worker implementation belongs in `cloudflare/oryn-craft-media`.

## Safe change workflow

1. Make UI changes in the relevant platform folder.
2. Put reusable business logic and API calls in `src/backend`.
3. Keep design tokens in `src/theme.ts` and shared theme state in `src/theme`.
4. Run `npm run typecheck` and `npm run web:build`; run the Android build/smoke workflow for native changes.
5. Test real authentication, database reads/writes and media upload/download/delete separately. A successful bundle or APK build is not an end-to-end cloud test.
6. Never place service-role keys, Firebase Admin private keys, Cloudinary secrets or object-storage credentials in app bundles.
