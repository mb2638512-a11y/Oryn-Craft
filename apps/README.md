# Platform applications

- `android/CloudOnlyApp.tsx`: Android/native application experience.
- `web/WebExperience.tsx`: browser experience.
- Both use shared services and theme modules from `../../src`.
- The Expo root remains `App.tsx`; do not change the app entry point or duplicate backend clients here.
