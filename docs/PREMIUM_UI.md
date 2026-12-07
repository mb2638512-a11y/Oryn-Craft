# ORYN Craft Premium UI System

## Direction

A creator-first visual workspace combining Pinterest-style discovery density with a dark neural interface. The design is intentionally original: editorial cards, adaptive masonry columns, quiet glass surfaces, bright signal accents, and generous mobile touch targets.

## Tokens

- Canvas: `#07070A`
- Surface: `#111116`
- Raised surface: `#17171E`
- Border: `#292934`
- Primary text: `#F8F7FC`
- Muted text: `#9B9BA8`
- Violet signal: `#8B5CF6`
- Cyan signal: `#62E6FF`
- Coral signal: `#FF7597`
- Green signal: `#B8F36B`
- Card radius: 22px
- Control radius: 14px

## Responsive behaviour

- Under 700px: one-column feed, compact top bar, bottom navigation.
- 700-1099px: two-column masonry feed.
- 1100-1499px: three-column masonry feed with persistent sidebar.
- 1500px and above: four-column masonry feed.

## UX principles

1. Creation is the primary action and remains visible in every main workspace state.
2. Search, filters, and content metrics live together above the visual feed.
3. Cards expose status, category, tags, media, favourite, edit, publish, and delete actions without opening a detail page.
4. The prompt editor uses progressive sections and keeps destructive actions outside the primary completion path.
5. Cloud state is communicated quietly rather than through intrusive banners.

## One branding everywhere

Web, Android and main share **one** visual identity. The tokens above are
the single source of truth and live in code at `src/theme.ts`
(`orynTheme`, `categoryColor`, `categoryGlyph`, `promptCategories`).

- **Main / Android dashboard** (`CloudOnlyApp.tsx`) imports `orynTheme`
  instead of defining its own colours.
- **Web** (`WebExperience.tsx`) uses the same dark canvas, surfaces,
  violet/cyan signals and 22px cards for the landing page, the sign-in
  page and the signed-in dashboard shell. The web shell embeds the
  shared dashboard (`<CloudOnlyApp embedded />`) so there is exactly
  one workspace UI — no light-theme web wrapper around a dark app.
- **Creator/community** (`AccountHub` dark palette) maps to the same
  tokens.
- The production branch (`firebase-auth-provider-separation`, deployed
  to Cloudflare Pages) now uses the same tokens: its dashboard dark
  palette and creator dark palette map to `orynTheme`, while its
  light-mode toggle (Android) is preserved. Do not add new
  per-platform hex values.

Web-specific behaviour: the public landing page contains a live
interactive demo workspace (search, filters, create, favourite,
publish) that mirrors the real dashboard patterns, so the first screen
is a working product preview rather than a read-only brochure.
