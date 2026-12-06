import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import { ResponseType } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { signInWithGoogleIdToken } from './firebaseAuth';

WebBrowser.maybeCompleteAuthSession();

type Props = {
  onError?: (error: Error) => void;
  label?: string;
  variant?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export default function GoogleSignInButton({ onError, label = 'Continue with Google', variant = 'light', style, textStyle }: Props) {
  const [busy, setBusy] = useState(false);
  const handled = useRef(false);
  const [request, response, promptAsync] = Google.useAuthRequest({
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    scopes: ['openid', 'profile', 'email'],
    responseType: ResponseType.IdToken,
  });

  useEffect(() => {
    if (response?.type !== 'success' || handled.current) return;
    const idToken = response.authentication?.idToken || response.params?.id_token;
    const accessToken = response.authentication?.accessToken || response.params?.access_token;
    if (!idToken) {
      handled.current = true;
      onError?.(new Error('Google sign-in completed without an ID token. Check the OAuth client IDs and redirect URI.'));
      return;
    }
    handled.current = true;
    setBusy(true);
    void signInWithGoogleIdToken(idToken, accessToken).catch(error => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }).finally(() => setBusy(false));
  }, [response, onError]);

  const dark = variant === 'dark';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!request || busy}
      onPress={() => { handled.current = false; void promptAsync(); }}
      style={[styles.button, dark ? styles.dark : styles.light, (!request || busy) && styles.disabled, style]}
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
