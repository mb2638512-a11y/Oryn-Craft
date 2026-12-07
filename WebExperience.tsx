import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { getCurrentSession } from './src/backend/auth';
import GoogleSignInButton from './src/backend/GoogleSignInButton';
import {
  sendFirebasePasswordReset,
  resendFirebaseVerificationEmail,
  refreshFirebaseEmailVerification,
  signInWithFirebasePassword,
  signOutFromBothAuthProviders,
  signUpWithFirebasePassword,
  subscribeToFirebaseAuth,
} from './src/backend/firebaseAuth';
import CloudOnlyApp from './CloudOnlyApp';
import AccountHub from './src/backend/AccountHub';
import { brand, categoryColorFor, orynLightTheme, orynTheme, promptCategories } from './src/theme';
import type { OrynPalette } from './src/theme';
import { useTheme } from './src/theme/ThemeContext';
import ThemeToggle from './src/theme/ThemeToggle';

const brandLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="n" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#080B16"/><stop offset="1" stop-color="#17152F"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F1E8FF"/><stop offset=".45" stop-color="#B9A5FF"/><stop offset="1" stop-color="#62D2E8"/></linearGradient></defs><rect x="12" y="12" width="488" height="488" rx="132" fill="url(#n)"/><rect x="13" y="13" width="486" height="486" rx="131" fill="none" stroke="#8172C9" stroke-opacity=".7" stroke-width="3"/><path d="M256 112c-80 0-144 64-144 144s64 144 144 144M256 112c-80 0 144 64 144 144 0 38-15 73-39 99" fill="none" stroke="url(#g)" stroke-width="31" stroke-linecap="round"/><path d="m215 211 73 45-73 45m73-45h65" fill="none" stroke="url(#g)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><path d="m359 101 8 24 24 8-24 8-8 24-8-24-24-8 24-8z" fill="#F4EFFF"/></svg>`;

/**
 * Web experience — one ORYN branding everywhere.
 *
 * The visual system is shared with the Android/main dashboard
 * (see src/theme.ts + docs/PREMIUM_UI.md): dark canvas, violet/cyan
 * signals, 22px cards. The landing page is no longer a read-only
 * brochure: the hero contains a live, interactive demo workspace
 * (search, filters, create, favourite, publish) that mirrors the
 * real dashboard patterns, and the signed-in shell provides a
 * proper web dashboard frame around the shared CloudOnlyApp.
 *
 * Authentication is the production Firebase flow (email/password +
 * Google sign-in from the firebase-auth-provider-separation branch).
 * This redesign changes presentation only — auth providers, backend
 * configuration and session handling are preserved exactly.
 */

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Section = 'workspace' | 'discover' | 'profile';
type NoticeTone = 'success' | 'error';
type DemoFilter = 'all' | 'draft' | 'published' | 'favorites';

type DemoPrompt = {
  id: string;
  title: string;
  body: string;
  category: string;
  status: 'draft' | 'published';
  favorite: boolean;
  tags: string[];
};

const stickyHeaderStyle = { position: 'sticky', top: 0, zIndex: 60 } as any;

function isAuthRoute() {
  return typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/auth';
}

function scrollToId(id: string) {
  if (typeof document !== 'undefined') {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

const initialDemoPrompts: DemoPrompt[] = [
  {
    id: 'demo-1',
    title: 'Editorial portrait direction',
    body: 'Soft window light, muted tones, shallow depth of field. Quiet, confident expression with generous negative space.',
    category: 'Images',
    status: 'draft',
    favorite: false,
    tags: ['portrait', 'lighting'],
  },
  {
    id: 'demo-2',
    title: 'Product launch framework',
    body: 'A three-week launch sequence: teaser, reveal, proof. Write for one clear audience and one clear action.',
    category: 'Business',
    status: 'draft',
    favorite: true,
    tags: ['launch', 'copy'],
  },
  {
    id: 'demo-3',
    title: 'Cinematic city scene',
    body: 'Rain-slick streets at blue hour, slow dolly-in, neon reflections. Mood: hopeful, not noir.',
    category: 'Videos',
    status: 'published',
    favorite: false,
    tags: ['cinematic'],
  },
  {
    id: 'demo-4',
    title: 'Coding assistant system prompt',
    body: 'You are a senior reviewer. Be precise, explain trade-offs, prefer small reversible changes.',
    category: 'Coding',
    status: 'published',
    favorite: true,
    tags: ['system', 'review'],
  },
];

export default function WebExperience() {
  const { width } = useWindowDimensions();
  const { dark } = useTheme();
  const s = useWebStyles();
  const t = dark ? orynTheme : orynLightTheme;
  const parallaxY = useRef(new Animated.Value(0)).current;
  const floatVal = useRef(new Animated.Value(0)).current;
  const glowVal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion) { floatVal.setValue(0.5); glowVal.setValue(0.5); return; }
    const floatAnim = Animated.loop(Animated.sequence([
      Animated.timing(floatVal, { toValue: 1, duration: 3800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      Animated.timing(floatVal, { toValue: 0, duration: 3800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
    ]));
    floatAnim.start();
    const glowAnim = Animated.loop(Animated.sequence([
      Animated.timing(glowVal, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      Animated.timing(glowVal, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
    ]));
    glowAnim.start();
    return () => { floatAnim.stop(); glowAnim.stop(); };
  }, [floatVal, glowVal]);
  const floatAY = floatVal.interpolate({ inputRange: [0, 1], outputRange: [-14, 14] });
  const floatAX = floatVal.interpolate({ inputRange: [0, 1], outputRange: [10, -10] });
  const floatBY = floatVal.interpolate({ inputRange: [0, 1], outputRange: [12, -12] });
  const floatBX = floatVal.interpolate({ inputRange: [0, 1], outputRange: [-8, 8] });
  const auraOneY = Animated.add(floatAY, parallaxY.interpolate({ inputRange: [0, 700], outputRange: [0, 130], extrapolate: 'clamp' }));
  const auraTwoY = Animated.add(floatBY, parallaxY.interpolate({ inputRange: [0, 700], outputRange: [0, -80], extrapolate: 'clamp' }));
  const ctaGlowOpacity = glowVal.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.24] });
  const orbitFloatY = floatVal.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] });
  const mobile = width < 760;
  const compact = width >= 760 && width < 1120;
  const stacked = width < 1024;
  const small = width < 480;
  const [session, setSession] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [authPage, setAuthPage] = useState(isAuthRoute);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [verificationPending, setVerificationPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<NoticeTone>('success');
  const [section, setSection] = useState<Section>('workspace');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const refreshSession = async () => {
      try {
        const current = await getCurrentSession();
        if (!active) return;
        setSession(current);
        if (current && typeof window !== 'undefined' && isAuthRoute()) {
          window.history.replaceState({}, '', '/');
        }
      } catch (error) {
        if (active) {
          setNoticeTone('error');
          setNotice(error instanceof Error ? error.message : 'Could not prepare your account.');
        }
      } finally {
        if (active) setChecking(false);
      }
    };
    void refreshSession();
    const unsubscribe = subscribeToFirebaseAuth((user) => {
      if (!user) { setSession(null); setChecking(false); return; }
      void refreshSession();
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setAuthPage(isAuthRoute());
      setNotice('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = authPage ? 'Sign in · ORYN Craft' : 'ORYN Craft · Your creative cloud';
    }
  }, [authPage]);

  function openPublicPage(nextAuthPage: boolean) {
    setAuthPage(nextAuthPage);
    setNotice('');
    if (typeof window !== 'undefined') {
      const nextPath = nextAuthPage ? '/auth' : '/';
      if (window.location.pathname !== nextPath) window.history.pushState({}, '', nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function submitEmailAuth() {
    if (!email.trim() || !password) { setNoticeTone('error'); setNotice('Enter your email and password.'); return; }
    if (authMode === 'signup' && password.length < 8) { setNoticeTone('error'); setNotice('Use a password with at least 8 characters.'); return; }
    if (authMode === 'signup' && password !== confirmPassword) { setNoticeTone('error'); setNotice('Your passwords do not match.'); return; }
    setAuthBusy(true); setNotice('');
    try {
      if (authMode === 'signup') {
        await signUpWithFirebasePassword(email.trim(), password);
        setVerificationPending(true);
        setNoticeTone('success');
        setNotice('Check your inbox for a verification link. Open it, then return here to finish setting up your account.');
      } else await signInWithFirebasePassword(email.trim(), password);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authentication failed. Please try again.';
      setNoticeTone('error');
      setNotice(message);
      if (/not verified|verify your email|verification/i.test(message)) setVerificationPending(true);
    }
    finally { setAuthBusy(false); }
  }

  async function confirmEmailVerification() {
    setAuthBusy(true); setNotice('');
    try {
      const verified = await refreshFirebaseEmailVerification();
      if (!verified) { setNoticeTone('error'); setNotice('Email is not verified yet. Open the link in your inbox, then try again.'); return; }
      setSession(await getCurrentSession());
      setVerificationPending(false);
      setNoticeTone('success');
      setNotice('Email verified. Your ORYN Craft cloud account is ready.');
    } catch (error) { setNoticeTone('error'); setNotice(error instanceof Error ? error.message : 'Account setup is incomplete.'); }
    finally { setAuthBusy(false); }
  }

  async function resendVerificationEmail() {
    setAuthBusy(true); setNotice('');
    try {
      const sent = await resendFirebaseVerificationEmail();
      setNoticeTone('success');
      setNotice(sent ? 'Verification email sent. Check your inbox and spam folder.' : 'Your email is already verified. Tap "I have verified my email".');
    } catch (error) { setNoticeTone('error'); setNotice(error instanceof Error ? error.message : 'Could not resend verification email.'); }
    finally { setAuthBusy(false); }
  }

  async function resetEmailPassword() {
    if (!email.trim()) { setNoticeTone('error'); setNotice('Enter your email address first.'); return; }
    setAuthBusy(true); setNotice('');
    try { await sendFirebasePasswordReset(email.trim()); setNoticeTone('success'); setNotice('Firebase has sent a password reset email. Follow its link to choose a new password.'); }
    catch (error) { setNoticeTone('error'); setNotice(error instanceof Error ? error.message : 'Could not send the password reset email.'); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    await signOutFromBothAuthProviders();
    setSection('workspace');
    setMenuOpen(false);
  }

  if (checking) {
    return (
      <View style={s.loading}>
        <SvgXml xml={brandLogo} width={54} height={54} />
        <ActivityIndicator color={t.cyan} size="small" />
        <Text style={s.muted}>Opening your workspace…</Text>
      </View>
    );
  }

  /* ------------------------------ Public ------------------------------ */
  if (!session) {
    return (
      <View style={s.page}>
        <View style={[s.header, mobile && s.headerMobile, stickyHeaderStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to ORYN Craft home"
            style={s.brand}
            onPress={() => openPublicPage(false)}
          >
            <Brand compact={mobile} />
          </Pressable>

          {!stacked && !authPage ? (
            <View style={s.navLinks}>
              <Pressable onPress={() => scrollToId('oryn-demo')}><Text style={s.navLink}>Live demo</Text></Pressable>
              <Pressable onPress={() => scrollToId('oryn-features')}><Text style={s.navLink}>Features</Text></Pressable>
              <Pressable onPress={() => scrollToId('oryn-workflow')}><Text style={s.navLink}>Workflow</Text></Pressable>
            </View>
          ) : null}

          <View style={s.headerActions}>
            <ThemeToggle compact />
            {!mobile && !authPage ? (
              <Pressable style={s.outlineButton} onPress={() => openPublicPage(true)}>
                <Text style={s.outlineText}>Sign in</Text>
              </Pressable>
            ) : null}
            <Pressable style={s.primaryButton} onPress={() => openPublicPage(!authPage)}>
              <Text style={s.primaryText}>{authPage ? 'Back to home' : mobile ? 'Get started' : 'Create free account'}</Text>
            </Pressable>
          </View>
        </View>

        {authPage ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.authPage, stacked && s.authPageMobile]}>
            <Animated.View style={[s.authAuraOne, { transform: [{ translateY: floatAY }] }]} />
            <Animated.View style={[s.authAuraTwo, { transform: [{ translateY: floatBY }] }]} />
            <Reveal style={{ flex: 1, width: '100%', maxWidth: 640 }}>
            <View style={[s.authStory, stacked && s.authStoryMobile]}>
              <Brand compact={mobile} />
              <View style={s.signalPill}>
                <View style={s.liveDot} />
                <Text style={s.signalText}>THE NEURAL CREATIVE WORKSPACE</Text>
              </View>
              <Text style={[s.authTitle, { fontSize: small ? 40 : width < 900 ? 48 : 58, lineHeight: small ? 44 : width < 900 ? 52 : 62 }]}>
                {brand.headline}{'\n'}<Text style={s.gradientWord}>{brand.headlineAccent}</Text>
              </Text>
              {!mobile ? (
                <>
                  <Text style={s.authLead}>A private visual home for prompts, references and creative systems. Designed to keep every idea connected and ready to evolve.</Text>
                  <View style={s.authFeatures}>
                    <FeatureRow icon="✦" title="Visual library" copy="An adaptive idea feed built for exploration." color={t.violet2} />
                    <FeatureRow icon="⌁" title="Cloud mind" copy="One living workspace across web and Android." color={t.cyan} />
                    <FeatureRow icon="◌" title="Creator network" copy="Publish only when an idea is ready." color={t.green} />
                  </View>
                </>
              ) : null}
            </View>
            </Reveal>

            <Reveal delay={120} style={{ width: '100%', maxWidth: 440 }}>
            <View style={s.authCard}>
              <Animated.View style={[s.orbit, { transform: [{ translateY: orbitFloatY }] }]}>
                <View style={s.orbitCore}><Text style={s.orbitGlyph}>O</Text></View>
                <View style={s.orbitNode} />
              </Animated.View>
              <View style={s.authCardTopRow}><Text style={s.cardKicker}>WELCOME TO ORYN</Text><ThemeToggle compact /></View>
              <Text style={s.cardTitle}>{authMode === 'signup' ? 'Create your account' : 'Sign in to your space'}</Text>
              <Text style={s.cardCopy}>Sign in once to reach your creative library on web and Android. Your private drafts stay yours until you choose to publish.</Text>
              <GoogleSignInButton
                variant={dark ? 'dark' : 'light'}
                onError={(error) => { setNoticeTone('error'); setNotice(error.message); }}
                style={s.googleButton}
              />
              <Text style={s.dividerLabel}>OR USE EMAIL & PASSWORD</Text>
              <View style={s.authModeRow}>
                <Pressable onPress={() => { setAuthMode('signin'); setNotice(''); }} style={({ pressed }) => [s.authModeButton, authMode === 'signin' && s.authModeButtonActive, pressed && s.pressed]}>
                  <Text style={[s.authModeText, authMode === 'signin' && s.authModeTextActive]}>Sign In</Text>
                </Pressable>
                <Pressable onPress={() => { setAuthMode('signup'); setNotice(''); }} style={({ pressed }) => [s.authModeButton, authMode === 'signup' && s.authModeButtonActive, pressed && s.pressed]}>
                  <Text style={[s.authModeText, authMode === 'signup' && s.authModeTextActive]}>Create account</Text>
                </Pressable>
              </View>
              <Text style={s.fieldLabel}>EMAIL ADDRESS</Text>
              <View style={s.emailWrap}>
                <Text style={s.emailIcon}>@</Text>
                <TextInput
                  value={email}
                  onChangeText={(value) => { setEmail(value); if (notice) setNotice(''); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  placeholderTextColor={t.dim}
                  style={[s.emailInput, mobile && s.inputMobile]}
                  onSubmitEditing={() => void submitEmailAuth()}
                  accessibilityLabel="Email address"
                />
              </View>
              <Text style={[s.fieldLabel, s.fieldLabelSpaced]}>PASSWORD</Text>
              <View style={s.emailWrap}>
                <Text style={s.emailIcon}>◇</Text>
                <TextInput
                  value={password}
                  onChangeText={(value) => { setPassword(value); if (notice) setNotice(''); }}
                  onSubmitEditing={() => void submitEmailAuth()}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                  placeholderTextColor={t.dim}
                  style={[s.emailInput, mobile && s.inputMobile]}
                  accessibilityLabel="Password"
                />
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  <Text style={s.passwordToggle}>{showPassword ? 'HIDE' : 'SHOW'}</Text>
                </Pressable>
              </View>
              {authMode === 'signup' ? (
                <>
                  <Text style={[s.fieldLabel, s.fieldLabelSpaced]}>CONFIRM PASSWORD</Text>
                  <View style={s.emailWrap}>
                    <Text style={s.emailIcon}>◇</Text>
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      onSubmitEditing={() => void submitEmailAuth()}
                      secureTextEntry={!showConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      placeholder="Enter your password again"
                      placeholderTextColor={t.dim}
                      style={[s.emailInput, mobile && s.inputMobile]}
                      accessibilityLabel="Confirm password"
                    />
                    <Pressable onPress={() => setShowConfirmPassword((v) => !v)} hitSlop={8} accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}>
                      <Text style={s.passwordToggle}>{showConfirmPassword ? 'HIDE' : 'SHOW'}</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
              <Pressable
                disabled={authBusy}
                onPress={() => void submitEmailAuth()}
                style={({ pressed }) => [s.authButton, pressed && s.pressed, authBusy && s.disabled]}
              >
                {authBusy
                  ? <ActivityIndicator color="#FFFFFF" size="small" />
                  : <Text style={s.authButtonText}>{authMode === 'signup' ? 'CREATE ACCOUNT  →' : 'SIGN IN  →'}</Text>}
              </Pressable>
              {authMode === 'signin' ? (
                <Pressable disabled={authBusy} onPress={() => void resetEmailPassword()} style={s.linkRow}>
                  <Text style={s.linkText}>Forgot password?</Text>
                </Pressable>
              ) : null}
              {verificationPending ? (
                <>
                  <Pressable disabled={authBusy} onPress={() => void resendVerificationEmail()} style={s.linkRow}>
                    <Text style={s.linkText}>Resend verification email</Text>
                  </Pressable>
                  <Pressable disabled={authBusy} onPress={() => void confirmEmailVerification()} style={s.linkRow}>
                    <Text style={s.linkText}>I have verified my email</Text>
                  </Pressable>
                </>
              ) : null}
              {notice ? (
                <View style={[s.noticeBox, noticeTone === 'error' ? s.noticeError : s.noticeSuccess]}>
                  <Text style={[s.noticeText, noticeTone === 'error' ? s.noticeErrorText : s.noticeSuccessText]}>{notice}</Text>
                </View>
              ) : null}
              <View style={s.secureRow}>
                <Text style={s.secureIcon}>◇</Text>
                <Text style={s.secureText}>Encrypted cloud sync · Private by default</Text>
              </View>
              <Text style={s.privacyText}>Your private drafts are not public unless you publish them.</Text>
              <Pressable onPress={() => openPublicPage(false)} style={s.backLinkWrap}>
                <Text style={s.backLink}>← Back to home</Text>
              </Pressable>
            </View>
            </Reveal>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={s.landing} showsVerticalScrollIndicator={false} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: parallaxY } } }], { useNativeDriver: false })} scrollEventThrottle={16}>
            {/* Hero + live demo */}
            <View style={[s.hero, mobile && s.heroMobile]}>
              <Animated.View style={[s.auraOne, { transform: [{ translateY: auraOneY }, { translateX: floatAX }] }]} />
              <Animated.View style={[s.auraTwo, { transform: [{ translateY: auraTwoY }, { translateX: floatBX }] }]} />
              <View style={[s.heroRow, stacked && s.heroRowMobile]}>
                <View style={s.heroCopy}>
                  <View style={s.signalPill}>
                    <View style={s.liveDot} />
                    <Text style={s.signalText}>THE NEURAL CREATIVE WORKSPACE</Text>
                  </View>
                  <Text style={[s.heroTitle, { fontSize: small ? 40 : width < 640 ? 46 : width < 900 ? 56 : width < 1200 ? 62 : 68, lineHeight: small ? 44 : width < 640 ? 50 : width < 900 ? 60 : width < 1200 ? 66 : 72 }]}>
                    {brand.headline}{'\n'}<Text style={s.gradientWord}>{brand.headlineAccent}</Text>
                  </Text>
                  <Text style={s.heroDescription}>
                    Capture prompts, organise references and build a body of work you can return to from any device. Private by default, ready to share when you are.
                  </Text>
                  <View style={s.heroActions}>
                    <Pressable onPress={() => openPublicPage(true)} style={({ pressed }) => [s.primaryButton, s.heroButton, pressed && s.pressed]}>
                      <Text style={s.primaryText}>Create your free space  →</Text>
                    </Pressable>
                    <Pressable onPress={() => scrollToId('oryn-demo')} style={s.outlineButton}>
                      <Text style={s.outlineText}>Try the live demo</Text>
                    </Pressable>
                  </View>
                  <Text style={s.heroMeta}>Free to start · No password required · One account everywhere</Text>
                  <View style={s.trustRow}>
                    <View style={s.trustPill}><Text style={[s.trustIcon, { color: t.cyan }]}>✓</Text><Text style={s.trustItem}>Cloud synced</Text></View>
                    <View style={s.trustPill}><Text style={[s.trustIcon, { color: t.violet2 }]}>◇</Text><Text style={s.trustItem}>Private drafts</Text></View>
                    <View style={s.trustPill}><Text style={[s.trustIcon, { color: t.green }]}>◎</Text><Text style={s.trustItem}>Creator community</Text></View>
                  </View>
                </View>

                <View nativeID="oryn-demo" style={[s.demoWrap, stacked && s.demoWrapStacked]}>
                  <OrbitRings />
                  <TiltCard maxTilt={4}>
                    <LiveDemo onSignIn={() => openPublicPage(true)} />
                  </TiltCard>
                </View>
              </View>
            </View>

            <KeywordMarquee />

            {/* Features */}
            <View nativeID="oryn-features" style={[s.section, mobile && s.sectionMobile]}>
              <Reveal style={{ width: '100%', alignItems: 'center' }}>
                <Text style={s.sectionKicker}>BUILT AROUND YOUR CREATIVE FLOW</Text>
                <Text style={[s.sectionTitle, mobile && s.sectionTitleMobile]}>Everything in its right place.</Text>
                <Text style={s.sectionIntro}>The same library, the same account, the same design system — on web and Android.</Text>
              </Reveal>
              <View style={[s.features, stacked && s.featuresMobile]}>
                <FeatureCard delay={0} number="01" icon="✦" color={t.violet2} title="A library that stays useful" body="Save prompts with categories, tags, collections, favourites and version history. Search everything from one command bar." />
                <FeatureCard delay={120} number="02" icon="⌁" color={t.cyan} title="Cloud mind" body="One living workspace across web and Android. Draft privately, attach references and continue exactly where you left off." />
                <FeatureCard delay={240} number="03" icon="◌" color={t.green} title="Share on your terms" body="Keep work private while it is forming, then publish selected pieces to the creator community whenever you choose." />
              </View>
            </View>

            {/* Workflow */}
            <View nativeID="oryn-workflow" style={[s.sectionAlt, mobile && s.sectionAltMobile]}>
              <Reveal style={{ width: '100%', alignItems: 'center' }}>
                <Text style={s.sectionKicker}>ONE SIMPLE CREATIVE FLOW</Text>
                <Text style={[s.sectionTitle, mobile && s.sectionTitleMobile]}>From spark to signal.</Text>
              </Reveal>
              <View style={[s.workflow, stacked && s.workflowMobile]}>
                <FlowStep delay={0} number="01" title="Capture" body="Save the thought before it disappears." />
                <FlowStep delay={90} number="02" title="Organise" body="Use tags, categories and collections." />
                <FlowStep delay={180} number="03" title="Create" body="Build on your strongest directions." />
                <FlowStep delay={270} number="04" title="Share" body="Publish only when the work is ready." />
              </View>
            </View>

            {/* Devices */}
            <View style={[s.section, mobile && s.sectionMobile]}>
              <Reveal style={{ width: '100%', maxWidth: 1180 }}>
              <View style={[s.devicePanel, mobile && s.devicePanelMobile]}>
                <View style={s.deviceCopy}>
                  <Text style={s.sectionKicker}>ONE ACCOUNT · EVERY DEVICE</Text>
                  <Text style={[s.deviceTitle, mobile && s.deviceTitleMobile]}>Start it here. Finish it anywhere.</Text>
                  <Text style={s.deviceBody}>Begin a prompt in your browser and continue in the Android app. Your cloud library, collections and published work stay in sync in real time.</Text>
                </View>
                <View style={s.devicePills}>
                  <View style={[s.devicePill, { borderColor: t.violet, backgroundColor: t.violetTint }]}>
                    <Text style={[s.devicePillIcon, { color: t.violet2 }]}>◎</Text>
                    <View><Text style={s.devicePillTitle}>Web</Text><Text style={s.devicePillSub}>THIS BROWSER</Text></View>
                  </View>
                  <View style={[s.devicePill, { borderColor: t.cyan, backgroundColor: t.cyanTint }]}>
                    <Text style={[s.devicePillIcon, { color: t.cyan }]}>▣</Text>
                    <View><Text style={s.devicePillTitle}>Android</Text><Text style={s.devicePillSub}>ORYN APP</Text></View>
                  </View>
                  <View style={s.syncPill}>
                    <View style={s.liveDot} />
                    <Text style={s.syncText}>CLOUD SYNCED</Text>
                  </View>
                </View>
              </View>
              </Reveal>
            </View>

            {/* CTA */}
            <View style={[s.section, mobile && s.sectionMobile]}>
              <Reveal style={{ width: '100%', maxWidth: 1180 }}>
              <TiltCard style={s.ctaPanel} maxTilt={4}>
                <Animated.View style={[s.ctaAura, { opacity: ctaGlowOpacity }]} />
                <Text style={s.cardKicker}>YOUR NEXT GOOD IDEA NEEDS A HOME</Text>
                <Text style={[s.ctaTitle, mobile && s.ctaTitleMobile]}>Start with one prompt. Build from there.</Text>
                <Text style={s.ctaCopy}>Create your free ORYN space and keep your creative work close — on every device.</Text>
                <Pressable onPress={() => openPublicPage(true)} style={({ pressed }) => [s.primaryButton, s.heroButton, pressed && s.pressed]}>
                  <Text style={s.primaryText}>Get started for free  →</Text>
                </Pressable>
              </TiltCard>
              </Reveal>
            </View>

            <View style={s.footer}>
              <Brand compact={mobile} />
              <Text style={s.footerText}>© ORYN CRAFT · YOUR CREATIVE CLOUD</Text>
              {!mobile ? (
                <View style={s.footerLinks}>
                  <Pressable onPress={() => scrollToId('oryn-demo')}><Text style={s.navLink}>Demo</Text></Pressable>
                  <Pressable onPress={() => scrollToId('oryn-features')}><Text style={s.navLink}>Features</Text></Pressable>
                  <Pressable onPress={() => scrollToId('oryn-workflow')}><Text style={s.navLink}>Workflow</Text></Pressable>
                </View>
              ) : null}
            </View>
          </ScrollView>
        )}
      </View>
    );
  }

  /* ---------------------------- Dashboard ---------------------------- */
  const items: { id: Section; label: string; icon: string }[] = [
    { id: 'workspace', label: 'My workspace', icon: '⌘' },
    { id: 'discover', label: 'Discover creators', icon: '◎' },
    { id: 'profile', label: 'My profile', icon: '◌' },
  ];
  const titles: Record<Section, string> = {
    workspace: brand.workspaceTitle,
    discover: brand.discoverTitle,
    profile: brand.profileTitle,
  };
  const initials = (session.user.email || 'O').slice(0, 1).toUpperCase();

  return (
    <View style={s.appShell}>
      {mobile ? (
        <View style={s.mobileTop}>
          <Pressable onPress={() => setSection('workspace')}><Brand compact /></Pressable>
          <ThemeToggle compact />
          <Pressable accessibilityLabel="Toggle navigation" onPress={() => setMenuOpen((v) => !v)} style={s.menuButton}>
            <Text style={s.menuGlyph}>{menuOpen ? '×' : '☰'}</Text>
          </Pressable>
        </View>
      ) : null}

      {mobile && menuOpen ? (
        <View style={s.mobileMenu}>
          {items.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={section === item.id}
              onPress={() => { setSection(item.id); setMenuOpen(false); }}
            />
          ))}
          <Pressable onPress={() => void signOut()} style={s.signOutRow}>
            <Text style={s.signOutText}>↗  Sign out</Text>
          </Pressable>
        </View>
      ) : null}

      {!mobile ? (
        <View style={[s.sidebar, { width: compact ? 84 : 248 }]}>
          <View style={compact && s.sidebarCompactBrand}>
            {compact ? (
              <SvgXml xml={brandLogo} width={36} height={36} />
            ) : (
              <Brand />
            )}
          </View>
          {!compact ? <Text style={s.sideLabel}>WORKSPACE</Text> : null}
          {items.map((item) => (
            <NavButton key={item.id} item={item} active={section === item.id} onPress={() => setSection(item.id)} compact={compact} />
          ))}
          <View style={s.spacer} />
          {!compact ? (
            <View style={s.neuralCard}>
              <View style={s.neuralOrb}><Text style={s.neuralOrbText}>✦</Text></View>
              <Text style={s.neuralTitle}>Cloud mind active</Text>
              <Text style={s.neuralCopy}>Every saved thought is synced across your devices.</Text>
              <View style={s.neuralStatus}>
                <View style={s.liveDot} />
                <Text style={s.neuralStatusText}>ALL SYSTEMS NOMINAL</Text>
              </View>
            </View>
          ) : null}
          <View style={s.sideUser}>
            <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
            {!compact ? (
              <View style={s.userDetails}>
                <Text numberOfLines={1} style={s.userEmail}>{session.user.email}</Text>
                <Text style={s.userPlan}>ORYN CLOUD</Text>
              </View>
            ) : null}
            <Pressable accessibilityLabel="Sign out" onPress={() => void signOut()} hitSlop={10}>
              <Text style={s.signOutIcon}>↗</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={s.appMain}>
        {!mobile ? (
          <View style={s.topbar}>
            <View>
              <Text style={s.topKicker}>ORYN / {section.toUpperCase()}</Text>
              <Text style={s.topTitle}>{titles[section]}</Text>
            </View>
            <View style={s.topbarRight}>
              <ThemeToggle compact />
              <View style={s.syncPill}>
                <View style={s.liveDot} />
                <Text style={s.syncText}>CLOUD SYNCED</Text>
              </View>
              <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
            </View>
          </View>
        ) : null}

        <View style={s.appContent}>
          <FadeIn resetKey={section}>
            {section === 'workspace' ? (
              <CloudOnlyApp embedded />
            ) : (
              <AccountHub dark={dark} localPrompts={[]} openProfile={section === 'profile'} />
            )}
          </FadeIn>
        </View>

        {mobile ? (
          <View style={s.bottomNav}>
            {items.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                active={section === item.id}
                onPress={() => setSection(item.id)}
                stacked
              />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------ Brand ------------------------------ */

function Brand({ compact = false }: { compact?: boolean }) {
  const { width } = useWindowDimensions();
  const s = useWebStyles();
  const logoSize = width < 480 ? 32 : 38;
  return (
    <View style={s.brand}>
      <SvgXml xml={brandLogo} width={logoSize} height={logoSize} />
      {!compact ? (
        <View>
          <Text style={s.brandName}>{brand.name}</Text>
          <Text style={s.brandSub}>{brand.tagline}</Text>
        </View>
      ) : null}
    </View>
  );
}

function FeatureRow({ icon, title, copy, color }: { icon: string; title: string; copy: string; color: string }) {
  const s = useWebStyles();
  return (
    <View style={s.featureRow}>
      <View style={[s.featureRowIcon, { borderColor: color }]}><Text style={[s.featureRowGlyph, { color }]}>{icon}</Text></View>
      <View style={s.featureRowCopy}>
        <Text style={s.featureRowTitle}>{title}</Text>
        <Text style={s.featureRowText}>{copy}</Text>
      </View>
    </View>
  );
}

function TiltCard({ children, style, maxTilt = 7 }: { children: ReactNode; style?: StyleProp<ViewStyle>; maxTilt?: number }) {
  const { width } = useWindowDimensions();
  const rotateX = useRef(new Animated.Value(0)).current;
  const rotateY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const sizeRef = useRef({ w: 0, h: 0 });
  const canTilt = width >= 1024 && !prefersReducedMotion;
  function handleMove(event: any) {
    if (!canTilt) return;
    const nativeEvent = event?.nativeEvent || {};
    const w = sizeRef.current.w || 1;
    const h = sizeRef.current.h || 1;
    const x = typeof nativeEvent.offsetX === 'number' ? nativeEvent.offsetX : (nativeEvent.locationX ?? w / 2);
    const y = typeof nativeEvent.offsetY === 'number' ? nativeEvent.offsetY : (nativeEvent.locationY ?? h / 2);
    Animated.spring(rotateY, { toValue: (x / w - 0.5) * 2 * maxTilt, useNativeDriver: false }).start();
    Animated.spring(rotateX, { toValue: (0.5 - y / h) * maxTilt * 0.8, useNativeDriver: false }).start();
  }
  function handleEnter() {
    if (canTilt) Animated.spring(scale, { toValue: 1.015, useNativeDriver: false }).start();
  }
  function handleLeave() {
    Animated.spring(rotateX, { toValue: 0, useNativeDriver: false }).start();
    Animated.spring(rotateY, { toValue: 0, useNativeDriver: false }).start();
    Animated.spring(scale, { toValue: 1, useNativeDriver: false }).start();
  }
  return (
    <Animated.View
      onLayout={(event) => { sizeRef.current = { w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height }; }}
      {...(canTilt ? ({ onPointerMove: handleMove, onPointerEnter: handleEnter, onPointerLeave: handleLeave } as any) : {})}
      style={[style, { transform: [{ perspective: 1000 }, { rotateX: rotateX.interpolate({ inputRange: [-10, 10], outputRange: ['-10deg', '10deg'], extrapolate: 'clamp' }) }, { rotateY: rotateY.interpolate({ inputRange: [-12, 12], outputRange: ['-12deg', '12deg'], extrapolate: 'clamp' }) }, { scale }] }]}
    >
      {children}
    </Animated.View>
  );
}

function Reveal({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const progress = useRef(new Animated.Value(prefersReducedMotion ? 1 : 0)).current;
  const revealId = useRef(`reveal-${Math.random().toString(36).slice(2, 9)}`).current;
  useEffect(() => {
    if (prefersReducedMotion) { progress.setValue(1); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: any;
    function start() {
      Animated.timing(progress, { toValue: 1, duration: 700, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    }
    const ObserverCtor = typeof window !== 'undefined' ? (window as any).IntersectionObserver : undefined;
    const el = typeof document !== 'undefined' ? document.getElementById(revealId) : null;
    if (ObserverCtor && el) {
      observer = new ObserverCtor((entries: any[]) => {
        if (entries.some((entry) => entry.isIntersecting)) { start(); observer.disconnect(); }
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      observer.observe(el);
    } else {
      timer = setTimeout(start, 200 + delay);
    }
    return () => { if (timer) clearTimeout(timer); if (observer) observer.disconnect(); };
  }, [delay, progress, revealId]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });
  return (
    <Animated.View nativeID={revealId} style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

function OrbitRings() {
  const s = useWebStyles();
  const { dark } = useTheme();
  const t = dark ? orynTheme : orynLightTheme;
  const rotate = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion) { rotate.setValue(0.25); return; }
    const anim = Animated.loop(Animated.timing(rotate, { toValue: 1, duration: 48000, easing: Easing.linear, useNativeDriver: false }));
    anim.start();
    return () => anim.stop();
  }, [rotate]);
  const rotation = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View pointerEvents="none" style={s.orbitRings}>
      <Animated.View style={[s.orbitRing, { transform: [{ rotate: rotation }] }]}>
        <View style={[s.orbitDot, { backgroundColor: t.cyan }]} />
      </Animated.View>
      <View style={s.orbitRingStatic} />
    </View>
  );
}

function KeywordMarquee() {
  const s = useWebStyles();
  const [halfWidth, setHalfWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion || halfWidth <= 0) return;
    x.setValue(0);
    const anim = Animated.loop(Animated.timing(x, { toValue: -halfWidth, duration: Math.max(12000, halfWidth * 28), easing: Easing.linear, useNativeDriver: false }));
    anim.start();
    return () => anim.stop();
  }, [halfWidth, x]);
  const words = ['PROMPT LIBRARY', 'COLLECTIONS', 'PRIVATE DRAFTS', 'CREATOR COMMUNITY', 'CLOUD SYNC', 'WEB + ANDROID', 'FAVOURITES', 'PUBLISH ON YOUR TERMS'];
  function row(key: string) {
    return (
      <View key={key} style={s.marqueeRow}>
        {words.map((word) => (
          <View key={`${key}-${word}`} style={s.marqueeItem}>
            <Text style={s.marqueeDot}>✦</Text>
            <Text style={s.marqueeText}>{word}</Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={s.marqueeWrap}>
      <Animated.View
        style={[s.marqueeTrack, { transform: [{ translateX: x }] }]}
        onLayout={(event) => {
          const w = event.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w / 2 - halfWidth) > 1) setHalfWidth(w / 2);
        }}
      >
        {row('a')}
        {row('b')}
      </Animated.View>
    </View>
  );
}

function FadeIn({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  const opacity = useRef(new Animated.Value(prefersReducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (prefersReducedMotion) { opacity.setValue(1); return; }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 350, useNativeDriver: false }).start();
  }, [opacity, resetKey]);
  return <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>;
}

function FeatureCard({ number, icon, color, title, body, delay = 0 }: { number: string; icon: string; color: string; title: string; body: string; delay?: number }) {
  const s = useWebStyles();
  return (
    <Reveal delay={delay} style={{ flex: 1 }}>
      <TiltCard style={s.featureCard} maxTilt={8}>
        <Text style={s.featureNumber}>{number}</Text>
        <View style={[s.featureCardIcon, { borderColor: color }]}><Text style={[s.featureCardGlyph, { color }]}>{icon}</Text></View>
        <Text style={s.featureCardTitle}>{title}</Text>
        <Text style={s.featureCardBody}>{body}</Text>
      </TiltCard>
    </Reveal>
  );
}

function FlowStep({ number, title, body, delay = 0 }: { number: string; title: string; body: string; delay?: number }) {
  const s = useWebStyles();
  return (
    <Reveal delay={delay} style={{ flex: 1 }}>
      <View style={s.flowStep}>
        <Text style={s.flowNumber}>{number}</Text>
        <Text style={s.flowTitle}>{title}</Text>
        <Text style={s.flowBody}>{body}</Text>
      </View>
    </Reveal>
  );
}

function NavButton({
  item,
  active,
  onPress,
  compact = false,
  stacked = false,
}: {
  item: { id: string; label: string; icon: string };
  active: boolean;
  onPress: () => void;
  compact?: boolean;
  stacked?: boolean;
}) {
  const s = useWebStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        s.navItem,
        active && s.navActive,
        compact && s.navCompact,
        stacked && s.navStacked,
        pressed && s.pressed,
      ]}
    >
      <Text style={[s.navIcon, active && s.navIconActive]}>{item.icon}</Text>
      {!compact ? <Text style={[s.navLabel, active && s.navLabelActive, stacked && s.navLabelStacked]}>{item.label}</Text> : null}
      {active && !compact && !stacked ? <View style={s.navPulse} /> : null}
    </Pressable>
  );
}

/* --------------------------- Live demo --------------------------- */

function LiveDemo({ onSignIn }: { onSignIn: () => void }) {
  const { dark } = useTheme();
  const { width } = useWindowDimensions();
  const s = useWebStyles();
  const t = dark ? orynTheme : orynLightTheme;
  const [prompts, setPrompts] = useState<DemoPrompt[]>(initialDemoPrompts);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DemoFilter>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newCategory, setNewCategory] = useState('AI');

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return prompts.filter((item) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'draft' && item.status === 'draft') ||
        (filter === 'published' && item.status === 'published') ||
        (filter === 'favorites' && item.favorite);
      return matchesFilter && (!term || [item.title, item.body, item.category, ...item.tags].join(' ').toLowerCase().includes(term));
    });
  }, [prompts, query, filter]);

  function addPrompt() {
    const title = newTitle.trim();
    if (!title) return;
    setPrompts((current) => [
      {
        id: `demo-${Date.now()}`,
        title,
        body: newBody.trim() || 'A new idea, captured in the demo library.',
        category: newCategory,
        status: 'draft',
        favorite: false,
        tags: ['demo'],
      },
      ...current,
    ]);
    setNewTitle('');
    setNewBody('');
    setFilter('all');
    setQuery('');
  }

  function toggleFavorite(id: string) {
    setPrompts((current) => current.map((item) => (item.id === id ? { ...item, favorite: !item.favorite } : item)));
  }

  function togglePublish(id: string) {
    setPrompts((current) =>
      current.map((item) => (item.id === id ? { ...item, status: item.status === 'published' ? 'draft' : 'published' } : item)),
    );
  }

  function removePrompt(id: string) {
    setPrompts((current) => current.filter((item) => item.id !== id));
  }

  const drafts = prompts.filter((p) => p.status === 'draft').length;
  const published = prompts.filter((p) => p.status === 'published').length;
  const favourites = prompts.filter((p) => p.favorite).length;
  const canAdd = newTitle.trim().length > 0;

  return (
    <View style={[s.demoPanel, width < 480 && s.demoPanelMobile]}>
      <View style={s.demoHeader}>
        <View>
          <Text style={s.demoKicker}>LIVE DEMO — TRY IT NOW</Text>
          <Text style={s.demoTitle}>Your idea feed</Text>
        </View>
        <View style={s.demoBadge}>
          <View style={[s.liveDot, { backgroundColor: t.violet2 }]} />
          <Text style={[s.syncText, { color: t.violet2 }]}>INTERACTIVE</Text>
        </View>
      </View>

      <View style={s.demoMetrics}>
        <DemoMetric value={prompts.length} label="IDEAS" color={t.cyan} icon="⌘" />
        <DemoMetric value={drafts} label="DRAFTS" color={t.violet2} icon="◇" />
        <DemoMetric value={published} label="PUBLISHED" color={t.green} icon="↗" />
        <DemoMetric value={favourites} label="FAVOURITES" color={t.coral} icon="☆" />
      </View>

      <View style={s.searchBox}>
        <Text style={s.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search prompts, tags, categories…"
          placeholderTextColor={t.dim}
          style={[s.searchInput, width < 760 && s.inputMobile]}
          accessibilityLabel="Search demo prompts"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}><Text style={s.searchClear}>×</Text></Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
        {(['all', 'draft', 'published', 'favorites'] as DemoFilter[]).map((item) => (
          <Pressable
            key={item}
            onPress={() => setFilter(item)}
            style={[s.filterChip, filter === item && s.filterChipActive]}
          >
            <Text style={[s.filterText, filter === item && s.filterTextActive]}>
              {item === 'all' ? 'ALL IDEAS' : item.toUpperCase()}
            </Text>
            {filter === item ? <View style={s.filterDot} /> : null}
          </Pressable>
        ))}
      </ScrollView>

      <View style={s.createBox}>
        <Text style={s.fieldLabel}>ADD A DEMO PROMPT</Text>
        <TextInput
          value={newTitle}
          onChangeText={setNewTitle}
          onSubmitEditing={addPrompt}
          placeholder="Prompt title — e.g. Neon portrait lighting"
          placeholderTextColor={t.dim}
          style={[s.createInput, width < 760 && s.inputMobile]}
          accessibilityLabel="Demo prompt title"
        />
        <TextInput
          value={newBody}
          onChangeText={setNewBody}
          placeholder="What should the AI create? (optional)"
          placeholderTextColor={t.dim}
          style={[s.createInput, width < 760 && s.inputMobile]}
          accessibilityLabel="Demo prompt body"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryRow}>
          {promptCategories.map((category) => (
            <Pressable
              key={category}
              onPress={() => setNewCategory(category)}
              style={[s.categoryChoice, newCategory === category && s.categoryChoiceActive]}
            >
              <Text style={[s.categoryChoiceText, newCategory === category && s.categoryChoiceTextActive]}>{category}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          disabled={!canAdd}
          onPress={addPrompt}
          style={({ pressed }) => [s.addButton, pressed && s.pressed, !canAdd && s.disabled]}
        >
          <Text style={s.addButtonText}>＋  ADD TO LIBRARY</Text>
        </Pressable>
      </View>

      <View style={s.demoCards}>
        {visible.length === 0 ? (
          <View style={s.demoEmpty}>
            <Text style={s.demoEmptyTitle}>No ideas match — yet.</Text>
            <Text style={s.demoEmptyCopy}>Try a different search, or add a new prompt above.</Text>
            <Pressable
              onPress={() => { setQuery(''); setFilter('all'); }}
              style={s.miniButton}
            >
              <Text style={s.miniButtonText}>CLEAR SEARCH</Text>
            </Pressable>
          </View>
        ) : (
          visible.map((item) => {
            const accent = categoryColorFor(item.category, dark);
            const publishedItem = item.status === 'published';
            return (
              <View key={item.id} style={s.demoCard}>
                <View style={s.demoCardTop}>
                  <View style={[s.categoryPill, { backgroundColor: accent + '18', borderColor: accent + '55' }]}>
                    <View style={[s.categoryDot, { backgroundColor: accent }]} />
                    <Text style={[s.categoryText, { color: accent }]}>{item.category.toUpperCase()}</Text>
                  </View>
                  <View style={s.spacer} />
                  <Pressable accessibilityLabel="Toggle favourite" onPress={() => toggleFavorite(item.id)} hitSlop={8}>
                    <Text style={[s.star, item.favorite && s.starActive]}>{item.favorite ? '★' : '☆'}</Text>
                  </Pressable>
                  <Pressable accessibilityLabel="Delete demo prompt" onPress={() => removePrompt(item.id)} hitSlop={8}>
                    <Text style={s.deleteGlyph}>×</Text>
                  </Pressable>
                </View>
                <Text style={s.demoCardTitle}>{item.title}</Text>
                <Text style={s.demoCardBody} numberOfLines={2}>{item.body}</Text>
                <View style={s.demoCardFooter}>
                  <View>
                    <Text style={[s.demoCardStatus, publishedItem && { color: t.green }]}>
                      {publishedItem ? '● LIVE SIGNAL' : 'PRIVATE DRAFT'}
                    </Text>
                    <View style={s.tagRow}>
                      {item.tags.map((tag) => (
                        <Text key={tag} style={s.tag}>#{tag}</Text>
                      ))}
                    </View>
                  </View>
                  <Pressable
                    accessibilityLabel={publishedItem ? 'Move back to draft' : 'Publish demo prompt'}
                    onPress={() => togglePublish(item.id)}
                    style={[s.publishButton, publishedItem && s.publishButtonLive]}
                  >
                    <Text style={[s.publishButtonText, publishedItem && { color: t.green }]}>
                      {publishedItem ? '●' : '↗'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      <View style={s.demoFooter}>
        <Text style={s.demoFooterText}>This demo lives only in your browser. Sign in to save real prompts to your cloud.</Text>
        <Pressable onPress={onSignIn} style={s.miniButton}>
          <Text style={s.miniButtonText}>SIGN IN TO SAVE  →</Text>
        </Pressable>
      </View>
    </View>
  );
}

function DemoMetric({ value, label, color, icon }: { value: number; label: string; color: string; icon: string }) {
  const s = useWebStyles();
  const anim = useRef(new Animated.Value(prefersReducedMotion ? value : 0)).current;
  const [display, setDisplay] = useState(prefersReducedMotion ? value : 0);
  useEffect(() => {
    if (prefersReducedMotion) { setDisplay(value); return; }
    const listenerId = anim.addListener(({ value: animatedValue }) => setDisplay(Math.round(animatedValue)));
    const animation = Animated.timing(anim, { toValue: value, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start();
    return () => { anim.removeListener(listenerId); animation.stop(); };
  }, [anim, value]);
  return (
    <View style={s.demoMetric}>
      <View style={s.demoMetricTop}>
        <Text style={[s.demoMetricIcon, { color }]}>{icon}</Text>
        <View style={[s.demoMetricSignal, { backgroundColor: color }]} />
      </View>
      <Text style={s.demoMetricValue}>{String(display).padStart(2, '0')}</Text>
      <Text style={s.demoMetricLabel}>{label}</Text>
    </View>
  );
}

/* ------------------------------ Styles ------------------------------ */

function makeStyles(t: OrynPalette) {
  return StyleSheet.create({
  page: { flex: 1, backgroundColor: t.bg },
  loading: { flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  loadingMark: { width: 48, height: 48, borderRadius: 15, backgroundColor: t.text, alignItems: 'center', justifyContent: 'center' },
  loadingGlyph: { color: t.bg, fontSize: 29, fontWeight: '900' },
  muted: { color: t.muted, fontSize: 13 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.45 },
  spacer: { flex: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 10, backgroundColor: t.green },

  /* Brand — mirrors the dashboard Brand component */
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: t.text, alignItems: 'center', justifyContent: 'center' },
  brandGlyph: { color: t.bg, fontSize: 24, fontWeight: '900' },
  brandName: { color: t.text, fontSize: 14, fontWeight: '900', letterSpacing: 1.8 },
  brandSub: { color: t.dim, fontSize: 7, fontWeight: '800', letterSpacing: 1.8, marginTop: 4 },

  /* Public header */
  header: {
    minHeight: 72,
    paddingHorizontal: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 18,
    borderBottomWidth: 1,
    borderColor: t.line,
    backgroundColor: t.headerBg,
  },
  headerMobile: { minHeight: 64, paddingHorizontal: 16 },
  navLinks: { flexDirection: 'row', alignItems: 'center', gap: 26 },
  navLink: { color: t.muted, fontSize: 12, fontWeight: '700' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  outlineButton: { borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12 },
  outlineText: { fontSize: 11, fontWeight: '800', color: t.text },
  primaryButton: { backgroundColor: t.violet, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
  heroButton: { paddingHorizontal: 20, paddingVertical: 14, borderRadius: 14 },

  /* Landing layout */
  landing: { paddingBottom: 28 },
  hero: { position: 'relative', overflow: 'hidden', paddingHorizontal: 28, paddingTop: 56, paddingBottom: 64 },
  heroMobile: { paddingHorizontal: 18, paddingTop: 36, paddingBottom: 44 },
  auraOne: { position: 'absolute', width: 640, height: 640, borderRadius: 640, backgroundColor: t.auraViolet, opacity: 0.16, top: -300, right: -160 },
  auraTwo: { position: 'absolute', width: 480, height: 480, borderRadius: 480, backgroundColor: t.auraCyan, opacity: 0.1, bottom: -260, left: -140 },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 40, maxWidth: 1380, width: '100%', alignSelf: 'center' },
  heroRowMobile: { flexDirection: 'column' },
  heroCopy: { flex: 1, minWidth: 0, paddingTop: 18 },
  signalPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.line, backgroundColor: '#111116CC', borderRadius: 30, paddingHorizontal: 13, paddingVertical: 9 },
  signalText: { color: t.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.5 },
  heroTitle: { color: t.text, fontSize: 66, lineHeight: 70, letterSpacing: -3, fontWeight: '900', marginTop: 24 },
  heroTitleMobile: { fontSize: 44, lineHeight: 48, letterSpacing: -2 },
  gradientWord: { color: t.violet2 },
  heroDescription: { color: t.muted, fontSize: 15, lineHeight: 25, maxWidth: 520, marginTop: 20 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 28 },
  heroMeta: { color: t.dim, fontSize: 10, marginTop: 14 },
  trustRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 26 },
  trustPill: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  trustIcon: { fontSize: 11, fontWeight: '900' },
  trustItem: { color: t.muted, fontSize: 10, fontWeight: '700' },

  /* Live demo */
  demoWrap: { flex: 1, minWidth: 0, width: '100%', maxWidth: 620, position: 'relative' },
  demoWrapStacked: { maxWidth: 780, alignSelf: 'center' },
  orbitRings: { position: 'absolute', width: 360, height: 360, top: -90, right: -70, zIndex: -1 },
  orbitRing: { position: 'absolute', width: 360, height: 360, borderRadius: 180, borderWidth: 1, borderColor: t.violet + '30' },
  orbitRingStatic: { position: 'absolute', width: 260, height: 260, borderRadius: 130, borderWidth: 1, borderColor: t.cyan + '24', top: 50, left: 50 },
  orbitDot: { position: 'absolute', top: 6, left: '50%', marginLeft: -5, width: 10, height: 10, borderRadius: 5 },
  marqueeWrap: { width: '100%', overflow: 'hidden', borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.line, backgroundColor: t.surface, paddingVertical: 14 },
  marqueeTrack: { flexDirection: 'row' },
  marqueeRow: { flexDirection: 'row', alignItems: 'center' },
  marqueeItem: { flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 36 },
  marqueeText: { color: t.muted, fontSize: 10, fontWeight: '900', letterSpacing: 2 },
  marqueeDot: { color: t.violet2, fontSize: 11, fontWeight: '900' },
  sectionMobile: { paddingHorizontal: 18, paddingVertical: 40 },
  sectionAltMobile: { paddingHorizontal: 18, paddingVertical: 40 },
  inputMobile: { fontSize: 16 },
  demoPanelMobile: { padding: 14, borderRadius: 20 },
  authCardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  demoPanel: {
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.line,
    borderRadius: 24,
    padding: 20,
    shadowColor: t.violet,
    shadowOpacity: t === orynTheme ? 0.5 : 0.14,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 24 },
    elevation: 18,
  },
  demoHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  demoKicker: { color: t.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 2 },
  demoTitle: { color: t.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.6, marginTop: 7 },
  demoBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.activeBorder, backgroundColor: t.activeBg, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7 },
  demoMetrics: { flexDirection: 'row', gap: 10, marginTop: 18 },
  demoMetric: { flex: 1, minWidth: 64, backgroundColor: t.raised, borderWidth: 1, borderColor: t.line, borderRadius: 16, padding: 12 },
  demoMetricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  demoMetricIcon: { fontSize: 13, fontWeight: '900' },
  demoMetricSignal: { width: 22, height: 3, borderRadius: 2 },
  demoMetricValue: { color: t.text, fontSize: 20, fontWeight: '900', marginTop: 8 },
  demoMetricLabel: { color: t.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1, marginTop: 3 },
  searchBox: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 14, backgroundColor: t.raised, borderWidth: 1, borderColor: t.line, paddingHorizontal: 14, marginTop: 14 },
  searchIcon: { color: t.cyan, fontSize: 18, marginRight: 10 },
  searchInput: { flex: 1, height: '100%', color: t.text, fontSize: 12, outlineStyle: 'none' } as any,
  searchClear: { color: t.muted, fontSize: 18, paddingLeft: 8 },
  filterRow: { gap: 8, paddingVertical: 12 },
  filterChip: { height: 34, borderRadius: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterChipActive: { borderColor: t.activeBorder, backgroundColor: t.activeBg },
  filterText: { color: t.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1 },
  filterTextActive: { color: t.violet2 },
  filterDot: { width: 5, height: 5, borderRadius: 6, backgroundColor: t.violet2 },
  createBox: { borderWidth: 1, borderColor: t.line, backgroundColor: t.raised, borderRadius: 18, padding: 14 },
  createInput: { minHeight: 44, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, borderRadius: 12, paddingHorizontal: 12, color: t.text, fontSize: 12, marginTop: 9, outlineStyle: 'none' } as any,
  categoryRow: { gap: 7, paddingVertical: 11 },
  categoryChoice: { borderWidth: 1, borderColor: t.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: t.surface },
  categoryChoiceActive: { borderColor: t.violet, backgroundColor: t.chipActiveBg },
  categoryChoiceText: { color: t.dim, fontSize: 8, fontWeight: '800' },
  categoryChoiceTextActive: { color: t.violet2 },
  addButton: { height: 44, borderRadius: 13, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center' },
  addButtonText: { color: '#FFF', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  demoCards: { gap: 10, marginTop: 14 },
  demoCard: { backgroundColor: t.raised, borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 15 },
  demoCardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  categoryPill: { borderRadius: 13, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryDot: { width: 5, height: 5, borderRadius: 6 },
  categoryText: { fontSize: 6, fontWeight: '900', letterSpacing: 1.1 },
  star: { color: t.dim, fontSize: 18 },
  starActive: { color: t.yellow },
  deleteGlyph: { color: '#6E5360', fontSize: 17, fontWeight: '700', paddingLeft: 2 },
  demoCardTitle: { color: t.text, fontSize: 15, fontWeight: '900', letterSpacing: -0.3, marginTop: 11 },
  demoCardBody: { color: t.muted, fontSize: 11, lineHeight: 17, marginTop: 6 },
  demoCardFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderColor: t.line, marginTop: 13, paddingTop: 12 },
  demoCardStatus: { color: t.muted, fontSize: 7, fontWeight: '900', letterSpacing: 1.1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  tag: { color: t.dim, fontSize: 8, backgroundColor: t.soft, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 4, overflow: 'hidden' },
  publishButton: { width: 34, height: 34, borderRadius: 11, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center' },
  publishButtonLive: { backgroundColor: t.liveBg, borderWidth: 1, borderColor: t.liveBorder },
  publishButtonText: { color: '#FFF', fontSize: 13, fontWeight: '900' },
  demoEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: t.line, borderRadius: 18, alignItems: 'center', padding: 22, gap: 8 },
  demoEmptyTitle: { color: t.text, fontSize: 14, fontWeight: '900' },
  demoEmptyCopy: { color: t.dim, fontSize: 10, marginBottom: 6 },
  miniButton: { borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  miniButtonText: { color: t.violet2, fontSize: 7, fontWeight: '900', letterSpacing: 1 },
  demoFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16 },
  demoFooterText: { color: t.dim, fontSize: 9, lineHeight: 14, flex: 1, minWidth: 180 },

  /* Sections */
  section: { paddingHorizontal: 28, paddingVertical: 54, alignItems: 'center' },
  sectionAlt: { paddingHorizontal: 28, paddingVertical: 54, alignItems: 'center', backgroundColor: t.surface, borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.line },
  sectionKicker: { color: t.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 2, textAlign: 'center' },
  sectionTitle: { color: t.text, fontSize: 34, fontWeight: '900', letterSpacing: -1.2, marginTop: 12, textAlign: 'center' },
  sectionTitleMobile: { fontSize: 27 },
  sectionIntro: { color: t.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', maxWidth: 560, marginTop: 10 },
  features: { flexDirection: 'row', gap: 14, maxWidth: 1180, width: '100%', marginTop: 34 },
  featuresMobile: { flexDirection: 'column' },
  featureCard: { flex: 1, position: 'relative', backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 22, overflow: 'hidden' },
  featureNumber: { position: 'absolute', right: 14, top: 6, color: t.ghostText, fontSize: 44, fontWeight: '900' },
  featureCardIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, backgroundColor: t.raised, alignItems: 'center', justifyContent: 'center' },
  featureCardGlyph: { fontSize: 17, fontWeight: '900' },
  featureCardTitle: { color: t.text, fontSize: 15, fontWeight: '900', marginTop: 16 },
  featureCardBody: { color: t.muted, fontSize: 11, lineHeight: 18, marginTop: 8 },
  workflow: { flexDirection: 'row', gap: 14, maxWidth: 1180, width: '100%', marginTop: 34 },
  workflowMobile: { flexDirection: 'column' },
  flowStep: { flex: 1, backgroundColor: t.raised, borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 18 },
  flowNumber: { color: t.violet2, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  flowTitle: { color: t.text, fontSize: 14, fontWeight: '900', marginTop: 10 },
  flowBody: { color: t.dim, fontSize: 10, lineHeight: 16, marginTop: 6 },

  /* Devices */
  devicePanel: { flexDirection: 'row', alignItems: 'center', gap: 36, maxWidth: 1180, width: '100%', backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: 24, padding: 30 },
  devicePanelMobile: { flexDirection: 'column', alignItems: 'stretch', padding: 22 },
  deviceCopy: { flex: 1, minWidth: 0 },
  deviceTitle: { color: t.text, fontSize: 28, fontWeight: '900', letterSpacing: -1, marginTop: 10 },
  deviceTitleMobile: { fontSize: 23 },
  deviceBody: { color: t.muted, fontSize: 12, lineHeight: 20, marginTop: 10, maxWidth: 520 },
  devicePills: { gap: 12, minWidth: 230 },
  devicePill: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 13 },
  devicePillIcon: { fontSize: 20, fontWeight: '900' },
  devicePillTitle: { color: t.text, fontSize: 13, fontWeight: '900' },
  devicePillSub: { color: t.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.2, marginTop: 3 },
  syncPill: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: t.greenTintBg, borderWidth: 1, borderColor: t.greenTintBorder, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, alignSelf: 'flex-start' },
  syncText: { fontSize: 7, fontWeight: '900', letterSpacing: 1, color: t.green },

  /* CTA + footer */
  ctaPanel: { position: 'relative', overflow: 'hidden', width: '100%', maxWidth: 1180, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: 24, paddingHorizontal: 28, paddingVertical: 44, alignItems: 'center' },
  ctaAura: { position: 'absolute', width: 420, height: 420, borderRadius: 420, backgroundColor: t.auraViolet, opacity: 0.18, top: -220 },
  ctaTitle: { color: t.text, fontSize: 34, fontWeight: '900', letterSpacing: -1.2, textAlign: 'center', marginTop: 14, maxWidth: 640 },
  ctaTitleMobile: { fontSize: 26 },
  ctaCopy: { color: t.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 12, marginBottom: 24, maxWidth: 520 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 28, paddingVertical: 26, borderTopWidth: 1, borderColor: t.line },
  footerText: { color: t.dim, fontSize: 8, fontWeight: '800', letterSpacing: 1.5 },
  footerLinks: { flexDirection: 'row', gap: 22 },

  /* Auth — mirrors the dashboard AuthScreen */
  authPage: { flexGrow: 1, minHeight: 640, padding: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 64, backgroundColor: t.bg },
  authPageMobile: { flexDirection: 'column', padding: 22, gap: 36 },
  authAuraOne: { position: 'absolute', width: 620, height: 620, borderRadius: 620, backgroundColor: t.auraViolet, opacity: 0.17, top: -260, right: -180 },
  authAuraTwo: { position: 'absolute', width: 480, height: 480, borderRadius: 480, backgroundColor: t.auraCyan, opacity: 0.1, bottom: -250, left: -120 },
  authStory: { flex: 1, minWidth: 270, maxWidth: 640 },
  authStoryMobile: { maxWidth: '100%' },
  authTitle: { color: t.text, fontSize: 58, lineHeight: 62, letterSpacing: -2.8, fontWeight: '900', marginTop: 24 },
  authTitleMobile: { fontSize: 42, lineHeight: 46, letterSpacing: -2 },
  authLead: { color: t.muted, fontSize: 14, lineHeight: 24, maxWidth: 540, marginTop: 20 },
  authFeatures: { marginTop: 34, gap: 15 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureRowIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' },
  featureRowGlyph: { fontSize: 17, fontWeight: '900' },
  featureRowCopy: { flex: 1 },
  featureRowTitle: { color: t.text, fontSize: 12, fontWeight: '900' },
  featureRowText: { color: t.dim, fontSize: 10, marginTop: 4 },
  authCard: { width: '100%', maxWidth: 440, backgroundColor: t.cardGlass, borderWidth: 1, borderColor: t.line, borderRadius: 28, padding: 30, shadowColor: t.violet, shadowOpacity: t === orynTheme ? 0.5 : 0.14, shadowRadius: 40, shadowOffset: { width: 0, height: 24 }, elevation: 18 },
  orbit: { width: 78, height: 78, borderRadius: 50, borderWidth: 1, borderColor: t.orbitLine, alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  orbitCore: { width: 48, height: 48, borderRadius: 30, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center' },
  orbitGlyph: { color: '#FFF', fontSize: 25, fontWeight: '900' },
  orbitNode: { position: 'absolute', width: 10, height: 10, borderRadius: 10, backgroundColor: t.cyan, top: 4, right: 8 },
  cardKicker: { color: t.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 2 },
  cardTitle: { color: t.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.8, marginTop: 10 },
  cardCopy: { color: t.muted, fontSize: 12, lineHeight: 20, marginTop: 10, marginBottom: 24 },
  fieldLabel: { color: t.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.4 },
  emailWrap: { marginTop: 9, height: 54, borderWidth: 1, borderColor: t.line, backgroundColor: t.soft, borderRadius: 15, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 },
  emailIcon: { color: t.violet2, fontSize: 14, fontWeight: '900', marginRight: 10 },
  emailInput: { flex: 1, height: '100%', color: t.text, fontSize: 12, outlineStyle: 'none' } as any,
  authButton: { height: 54, borderRadius: 15, backgroundColor: t.violet, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  authButtonText: { color: '#FFF', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  noticeBox: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, marginTop: 14 },
  noticeSuccess: { borderColor: t.liveBorder, backgroundColor: '#B8F36B12' },
  noticeError: { borderColor: t.coralTintBorder, backgroundColor: t.coralTintBg },
  noticeText: { fontSize: 10, lineHeight: 16 },
  noticeSuccessText: { color: t.green },
  noticeErrorText: { color: t.coral },
  secureRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 20 },
  secureIcon: { color: t.green, fontSize: 12 },
  secureText: { color: t.dim, fontSize: 9 },
  backLinkWrap: { alignItems: 'center', marginTop: 18 },
  backLink: { fontSize: 10, fontWeight: '800', color: t.muted },
  fieldLabelSpaced: { marginTop: 14 },
  googleButton: { width: '100%', marginTop: 2 },
  dividerLabel: { color: t.dim, fontSize: 8, fontWeight: '900', letterSpacing: 1.4, textAlign: 'center', marginTop: 20, marginBottom: 12 },
  authModeRow: { flexDirection: 'row', gap: 8, marginBottom: 2 },
  authModeButton: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.raised, alignItems: 'center', justifyContent: 'center' },
  authModeButtonActive: { borderColor: t.activeBorder, backgroundColor: t.activeBg },
  authModeText: { color: t.dim, fontSize: 10, fontWeight: '800' },
  authModeTextActive: { color: t.violet2, fontWeight: '900' },
  linkRow: { alignItems: 'center', marginTop: 14 },
  linkText: { color: t.violet2, fontSize: 10, fontWeight: '800' },
  privacyText: { color: t.dim, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 18 },
  passwordToggle: { color: t.violet2, fontSize: 8, fontWeight: '900', letterSpacing: 1, paddingLeft: 10 },

  /* Dashboard shell — mirrors CloudOnlyApp Sidebar/TopBar */
  appShell: { flex: 1, flexDirection: 'row', backgroundColor: t.bg },
  sidebar: { backgroundColor: t.surface, borderRightWidth: 1, borderColor: t.line, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 16 },
  sidebarCompactBrand: { alignItems: 'center' },
  sideLabel: { color: t.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.8, marginBottom: 11, marginLeft: 10, marginTop: 30 },
  navItem: { height: 46, paddingHorizontal: 12, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 5, position: 'relative' },
  navActive: { backgroundColor: t.soft },
  navCompact: { justifyContent: 'center', paddingHorizontal: 0 },
  navStacked: { flexDirection: 'column', height: 'auto', gap: 3, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 0 },
  navIcon: { fontSize: 17, color: t.dim, width: 22, textAlign: 'center' },
  navIconActive: { color: t.cyan },
  navLabel: { fontSize: 11, fontWeight: '700', color: t.muted },
  navLabelActive: { color: t.text, fontWeight: '900' },
  navLabelStacked: { fontSize: 8 },
  navPulse: { position: 'absolute', right: 11, width: 6, height: 6, borderRadius: 8, backgroundColor: t.cyan },
  neuralCard: { borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 15, backgroundColor: t.raised, marginBottom: 18 },
  neuralOrb: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#8B5CF622', alignItems: 'center', justifyContent: 'center' },
  neuralOrbText: { color: t.violet2, fontSize: 16 },
  neuralTitle: { color: t.text, fontSize: 11, fontWeight: '900', marginTop: 12 },
  neuralCopy: { color: t.dim, fontSize: 9, lineHeight: 15, marginTop: 5 },
  neuralStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13 },
  neuralStatusText: { color: t.green, fontSize: 6, fontWeight: '900', letterSpacing: 1 },
  sideUser: { borderTopWidth: 1, borderColor: t.line, paddingTop: 15, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#8B5CF622', borderWidth: 1, borderColor: t.orbitLine, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '900', color: t.violet2 },
  userDetails: { flex: 1, minWidth: 0 },
  userEmail: { fontSize: 10, fontWeight: '800', color: t.text },
  userPlan: { fontSize: 7, fontWeight: '900', color: t.dim, letterSpacing: 1, marginTop: 3 },
  signOutIcon: { fontSize: 16, color: t.muted, padding: 6 },
  appMain: { flex: 1, minWidth: 0, backgroundColor: t.bg },
  topbar: { minHeight: 72, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, backgroundColor: t.surface, borderBottomWidth: 1, borderColor: t.line },
  topKicker: { color: t.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.6 },
  topTitle: { color: t.text, fontSize: 16, fontWeight: '900', marginTop: 4 },
  topbarRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  appContent: { flex: 1, minHeight: 0 },
  mobileTop: { height: 60, backgroundColor: t.surface, borderBottomWidth: 1, borderColor: t.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuButton: { padding: 8 },
  menuGlyph: { fontSize: 20, color: t.text },
  mobileMenu: { backgroundColor: t.surface, padding: 12, borderBottomWidth: 1, borderColor: t.line },
  signOutRow: { padding: 12 },
  signOutText: { fontSize: 11, fontWeight: '800', color: t.coral },
  bottomNav: { minHeight: 62, backgroundColor: t.surface, borderTopWidth: 1, borderColor: t.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6, paddingVertical: 6 },
});
}

function useWebStyles() {
  const { dark } = useTheme();
  return useMemo(() => makeStyles(dark ? orynTheme : orynLightTheme), [dark]);
}
