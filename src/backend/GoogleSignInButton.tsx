import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { signInWithGoogleIdToken, signInWithGooglePopup } from './firebaseAuth';

WebBrowser.maybeCompleteAuthSession();

type Props = {
  onError?: (error: Error) => void;
  label?: string;
  variant?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

function friendlyGoogleError(error: unknown): Error {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as {code: unknown}).code) : '';
  const message = error instanceof Error ? error.message : String(error);
  const known: Record<string, string> = {
    'auth/unauthorized-domain': 'Google sign-in is blocked for this website domain. Add oryn-craft.pages.dev to Firebase Authentication → Settings → Authorized domains.',
    'auth/operation-not-allowed': 'Google sign-in is disabled in Firebase. Enable the Google provider in Authentication → Sign-in method.',
    'auth/popup-blocked': 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.',
    'auth/popup-closed-by-user': 'The Google sign-in window was closed before sign-in finished.',
    'auth/cancelled-popup-request': 'Another Google sign-in window is already open. Close it and try again.',
    'auth/network-request-failed': 'Network connection failed during Google sign-in. Check your internet and retry.',
    'auth/account-exists-with-different-credential': 'An account already exists with this email using another sign-in method. Sign in with that method first.',
    'auth/invalid-api-key': 'Firebase Web API key is invalid. Check the public Firebase Web app configuration.',
  };
  if (/supabase|firebase-set-role|role claim|Edge Function/i.test(message)) {
    return new Error('Google sign-in could not finish setting up your workspace. Please try again.');
  }
  return new Error(known[code] || `Google sign-in failed${code ? ` (${code})` : ''}: ${message}`);
}

export default function GoogleSignInButton(props: Props) {
  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  // Expo AuthSession throws during hook initialization when the platform's
  // OAuth client ID is missing. Keep Android app startup safe until the
  // Firebase project's Android OAuth client and signing fingerprints exist.
  if (Platform.OS !== 'web' && !androidClientId) {
    const dark = props.variant === 'dark';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Google sign-in is not configured"
        disabled
        style={[styles.button, dark ? styles.dark : styles.light, styles.disabled, props.style]}
      >
        <Text style={[styles.googleMark, dark && styles.googleMarkDark]}>G</Text>
        <Text style={[styles.text, dark && styles.textDark, props.textStyle]}>Google sign-in not configured</Text>
      </Pressable>
    );
  }
  return <ConfiguredGoogleSignInButton {...props} androidClientId={androidClientId} />;
}

function ConfiguredGoogleSignInButton({
  onError,
  label = 'Continue with Google',
  variant = 'light',
  style,
  textStyle,
  androidClientId,
}: Props & { androidClientId?: string }) {
  const [busy, setBusy] = useState(false);
  const handled = useRef(false);
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    androidClientId,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '1098279396877-l9n51s7q0imb9a9pndh0e0p4085c81to.apps.googleusercontent.com',
    scopes: ['openid', 'profile', 'email'],
  }, { native: 'oryn-craft:/oauthredirect' });

  useEffect(() => {
    if (Platform.OS === 'web' || response?.type !== 'success' || handled.current) return;
    const idToken = response.authentication?.idToken || response.params?.id_token;
    if (!idToken) {
      handled.current = true;
      onError?.(new Error('Google sign-in completed without an ID token. Check the OAuth client IDs and redirect URI.'));
      return;
    }
    handled.current = true;
    setBusy(true);
    void signInWithGoogleIdToken(idToken).catch(error => {
      onError?.(friendlyGoogleError(error));
    }).finally(() => setBusy(false));
  }, [response, onError]);

  const dark = variant === 'dark';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={(Platform.OS !== 'web' && !request) || busy}
      onPress={() => {
        handled.current = false;
        if (Platform.OS === 'web') {
          setBusy(true);
          void signInWithGooglePopup()
            .catch(error => onError?.(friendlyGoogleError(error)))
            .finally(() => setBusy(false));
        } else {
          void promptAsync();
        }
      }}
      style={[styles.button, dark ? styles.dark : styles.light, ((Platform.OS !== 'web' && !request) || busy) && styles.disabled, style]}
    >
      {busy ? <ActivityIndicator size="small" color={dark ? '#FFFFFF' : '#24212B'} /> : <Text style={[styles.googleMark, dark && styles.googleMarkDark]}>G</Text>}
      <Text style={[styles.text, dark && styles.textDark, textStyle]}>{busy ? 'Signing in…' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11, paddingHorizontal: 16 },
  light: { backgroundColor: '#FFFFFF', borderColor: '#E4DFEB' },
  dark: { backgroundColor: '#241E31', borderColor: '#51445F' },
  disabled: { opacity: 0.55 },
  googleMark: { fontSize: 17, fontWeight: '900', color: '#4285F4' },
  googleMarkDark: { color: '#FFFFFF' },
  text: { color: '#272331', fontSize: 12, fontWeight: '800' },
  textDark: { color: '#FFFFFF' },
});
