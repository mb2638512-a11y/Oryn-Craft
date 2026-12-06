export const ORYN_STREAM_BACKGROUND_TASK = 'oryn-stream-lab-background-sync';

// Browser tabs cannot use the Android WorkManager background task integration.
// Foreground sync can still be initiated while the web app is open.
export async function ensureStreamBackgroundSync(): Promise<void> {}
