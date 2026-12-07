# Google sign-in configuration

ORYN Craft uses Firebase Authentication as the only sign-in provider.

## Web

1. Open Firebase Console → Authentication → Sign-in method.
2. Enable the **Google** provider and select a support email.
3. Open Authentication → Settings → Authorized domains.
4. Add the exact Cloudflare Pages hostname: `oryn-craft.pages.dev`. Add the preview hostname too if testing a branch deployment.
5. Confirm the Firebase Web app uses the same project as the deployed Edge Function `firebase-set-role`.
6. In the deployed web build, verify `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, and `EXPO_PUBLIC_FIREBASE_APP_ID` refer to that same Firebase Web app.

The browser flow uses Firebase `signInWithPopup`. The app displays actionable guidance for common Firebase OAuth errors, including unauthorized domain and disabled provider.

## Android

1. Register the Android app package `com.oryncraft` in the same Firebase project.
2. Add SHA-1 and SHA-256 fingerprints for every signing certificate used by the APK (debug, EAS preview, and production as applicable).
3. Ensure the Google Android OAuth client is created for package `com.oryncraft` and the matching SHA fingerprints.
4. Set `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` in the EAS build environment before producing an APK. Without this value the Android Google button is intentionally disabled rather than crashing app startup.
5. Keep the Web OAuth client ID in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for native AuthSession configuration.

## Important

Do not paste Firebase service-account private keys or OAuth client secrets into the app, repository, or chat. Public Firebase Web configuration and OAuth client IDs are not service-account secrets. A successful browser popup is not enough to prove the account can access the cloud workspace: the verified Firebase identity must also receive the Supabase authenticated role through the deployed `firebase-set-role` function.
