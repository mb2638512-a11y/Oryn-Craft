import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { getSupabase, isSupabaseConfigured } from './client';
import { getCurrentSession } from './auth';
import { subscribeToFirebaseAuth } from './firebaseAuth';

type Props = {
  dark: boolean;
  refreshKey?: number;
  onPress: () => void;
};

export default function ProfileQuickAccess({ dark, refreshKey = 0, onPress }: Props) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('Your profile');
  const [isSignedIn, setIsSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setAvatarUrl(null);
      setDisplayName('Your profile');
      setIsSignedIn(false);
      return;
    }
    try {
      const supabase = getSupabase();
      const session = await getCurrentSession();
      if (!session?.user) {
        setAvatarUrl(null);
        setDisplayName('Sign in');
        setIsSignedIn(false);
        return;
      }
      setIsSignedIn(true);
      const fallbackName =
        (session.user.user_metadata?.display_name as string | undefined) ||
        session.user.email?.split('@')[0] ||
        'Creator';
      setDisplayName(fallbackName);
      const { data, error } = await supabase.from('profiles')
        .select('display_name, avatar_path')
        .eq('id', session.user.id)
        .maybeSingle();
      if (error) throw error;
      if (data?.display_name) setDisplayName(data.display_name);
      const path = data?.avatar_path as string | null | undefined;
      if (path) {
        const url = path.startsWith('http')
          ? path
          : supabase.storage.from('creator-media').getPublicUrl(path).data.publicUrl;
        setAvatarUrl(url);
      } else {
        const metadataAvatar =
          (session.user.user_metadata?.avatar_url as string | undefined) ||
          (session.user.user_metadata?.picture as string | undefined) || null;
        setAvatarUrl(metadataAvatar);
      }
    } catch {
      // Keep the quick-access surface usable even if profile metadata is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void refresh();
    return subscribeToFirebaseAuth(() => { void refresh(); });
  }, [refresh, refreshKey]);

  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'U';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${displayName} profile`}
      accessibilityHint="Opens your creator profile and account settings"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.outer,
        { backgroundColor: dark ? '#211A30' : '#FFFFFF', borderColor: dark ? '#66518A' : '#D9CBEF' },
        pressed && styles.pressed,
      ]}
    >
      {avatarUrl
        ? <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        : <View style={[styles.fallback, { backgroundColor: dark ? '#47345F' : '#EDE5FA' }]}>
            <Text style={[styles.initials, { color: dark ? '#F3EAFE' : '#65449A' }]}>{initials}</Text>
          </View>}
      <View style={[styles.statusDot, { borderColor: dark ? '#100D18' : '#FFFFFF', backgroundColor: isSignedIn ? '#43C58B' : '#92909A' }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#7B58BD',
    shadowOpacity: 0.2,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 3 },
  },
  avatar: { width: 37, height: 37, borderRadius: 13, backgroundColor: '#6E5A8E' },
  fallback: { width: 37, height: 37, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 13, fontWeight: '900', letterSpacing: 0.3 },
  statusDot: { position: 'absolute', right: -1, bottom: -1, width: 11, height: 11, borderRadius: 6, backgroundColor: '#92909A', borderWidth: 2 },
  pressed: { transform: [{ scale: 0.94 }] },
});
