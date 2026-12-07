# ORYN Craft — Landing and authentication experience

## Product promise
ORYN Craft is a personal creative library for prompts and their visual references. Users can save and organise prompts, attach image/video references, keep drafts private, and publish selected work to the creator community. The same account and library are available on web and Android.

## Landing-page information architecture
1. **Global header** — brand, concise cross-device promise, theme switch, sign-in (desktop) and primary get-started action.
2. **Hero** — one clear outcome-led headline, one supporting paragraph, a single primary action and a workspace preview. Avoid unsupported user counts, performance claims or fabricated usage metrics.
3. **Product proof** — preview illustrates the actual prompt-library workflow: save, organise, attach references and publish deliberately. Example content is illustrative, not real account data.
4. **Three capability pillars**
   - Organise: categories, tags, collections and favourites.
   - Create: keep prompt text and image/video references together.
   - Share: publish a selected draft to the creator community.
5. **Closing CTA** — repeat the same primary action and reassure users that drafts remain private until published.
6. **Footer** — restrained brand and product identification.

## Authentication information architecture
- Keep sign-in and account creation in one focused card with an explicit mode switch.
- Google sign-in is the fast path; email/password remains the alternative.
- Sign-up asks for email, password and confirmation; communicate the minimum password length before submission.
- Explain verification only when it is relevant to the current sign-up flow. Provide resend and “I have verified” actions as recovery steps, not as unrelated links on every sign-in screen.
- Password reset belongs to the sign-in flow and should ask for an email first.
- Keep backend vendor names and implementation details out of user-facing copy.
- Use clear loading, success and error feedback; disable duplicate submissions while an action is in progress.

## Visual and interaction principles
- One visual system across landing, auth and app: shared brand palette, typography scale, radii, borders, shadows and theme preference.
- Desktop: two-column hero and auth composition with readable maximum widths.
- Mobile: single-column flow, compact header actions, comfortable touch targets and no horizontal overflow.
- Maintain visible focus/pressed/disabled states, meaningful input labels, keyboard-friendly fields and sufficient text contrast in both themes.
- Use plain language and benefit-led headings. Avoid jargon, repeated CTAs with different meanings, fake statistics and claims that imply unverified functionality.

## Identity and data architecture
- Firebase Authentication is the single identity provider for web and Android.
- Supabase is the application data layer; Firebase identity is mapped to the app's internal profile UUID.
- Cloudflare Pages hosts the web client; the Cloudflare media Worker handles authenticated media operations.
- Theme selection is a client preference shared across the app and persisted locally. It is independent of account identity and cloud data.
- Production OAuth, database, media and cross-device behaviour must be verified against live configuration before being described as fully working.
