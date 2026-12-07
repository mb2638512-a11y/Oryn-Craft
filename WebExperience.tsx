import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from './src/backend/client';
import CloudOnlyApp from './CloudOnlyApp';
import AccountHub from './src/backend/AccountHub';

type Section = 'workspace' | 'discover' | 'profile';
type NoticeTone = 'success' | 'error';

const purple = '#8B5CF6';
const ink = '#15111D';
const muted = '#756F80';

function isAuthRoute() {
  return typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/auth';
}

export default function WebExperience() {
  const { width } = useWindowDimensions();
  const mobile = width < 760;
  const compact = width >= 760 && width < 1120;
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [authPage, setAuthPage] = useState(isAuthRoute);
  const [email, setEmail] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<NoticeTone>('success');
  const [section, setSection] = useState<Section>('workspace');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session && typeof window !== 'undefined' && isAuthRoute()) {
        window.history.replaceState({}, '', '/');
      }
      setChecking(false);
    }).catch(() => setChecking(false));

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next && typeof window !== 'undefined' && isAuthRoute()) {
        window.history.replaceState({}, '', '/');
      }
    });
    return () => data.subscription.unsubscribe();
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

  async function sendMagicLink() {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setNoticeTone('error');
      setNotice('Enter a valid email address.');
      return;
    }

    setAuthBusy(true);
    setNotice('');
    try {
      const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
      const { error } = await getSupabase().auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
      });
      if (error) throw error;
      setNoticeTone('success');
      setNotice(`Sign-in link sent to ${cleanEmail}. It may take a minute to arrive.`);
    } catch (error) {
      setNoticeTone('error');
      setNotice(error instanceof Error ? error.message : 'Could not send your sign-in link. Try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    await getSupabase().auth.signOut();
    setSection('workspace');
    setMenuOpen(false);
  }

  if (checking) {
    return (
      <View style={s.loading}>
        <View style={s.loadingMark}><Text style={s.loadingGlyph}>O</Text></View>
        <ActivityIndicator color={purple} size="small" />
        <Text style={s.muted}>Opening your workspace…</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={s.page}>
        <View style={[s.publicHeader, mobile && s.publicHeaderMobile]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to ORYN Craft home"
            style={s.brand}
            onPress={() => openPublicPage(false)}
          >
            <View style={[s.logoMark, mobile && s.logoMarkMobile]}><Text style={s.logoGlyph}>O</Text></View>
            <View>
              <Text style={s.brandName}>ORYN CRAFT</Text>
              {!mobile ? <Text style={s.brandSub}>YOUR CREATIVE CLOUD</Text> : null}
            </View>
          </Pressable>
          <View style={s.headerActions}>
            {!mobile ? <Text style={s.headerNote}>One library. Every device.</Text> : null}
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
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[s.authPage, mobile && s.authPageMobile]}
          >
            <View style={[s.authVisual, mobile && s.authVisualMobile]}>
              <View style={s.eyebrow}><View style={s.dot} /><Text style={s.eyebrowText}>PASSWORD-FREE ACCESS</Text></View>
              <Text style={[s.authTitle, mobile && s.authTitleMobile]}>Welcome back to your creative space.</Text>
              {!mobile ? (
                <>
                  <Text style={s.authCopy}>Use one secure link to access your prompts, collections and published work on web and Android.</Text>
                  <View style={s.authPoints}>
                    <Text style={s.point}>✦  No password to remember</Text>
                    <Text style={s.point}>✦  Private drafts stay private</Text>
                    <Text style={s.point}>✦  Your library stays in sync</Text>
                  </View>
                </>
              ) : null}
            </View>

            <View style={[s.authCard, mobile && s.authCardMobile]}>
              <View style={s.cardIcon}><Text style={s.cardIconText}>→</Text></View>
              <Text style={s.cardKicker}>SECURE SIGN IN</Text>
              <Text style={s.cardTitle}>Continue with email</Text>
              <Text style={s.cardCopy}>Enter your email and we’ll send a one-time sign-in link. New here? Your free account will be created automatically.</Text>
              <Text style={s.fieldLabel}>EMAIL ADDRESS</Text>
              <TextInput
                value={email}
                onChangeText={(value) => { setEmail(value); if (notice) setNotice(''); }}
                onSubmitEditing={() => void sendMagicLink()}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                returnKeyType="send"
                placeholder="you@example.com"
                placeholderTextColor="#8F879C"
                style={s.emailInput}
                accessibilityLabel="Email address"
              />
              <Pressable
                accessibilityRole="button"
                disabled={authBusy}
                onPress={() => void sendMagicLink()}
                style={[s.primaryButton, s.fullButton, authBusy && s.disabled]}
              >
                {authBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.primaryText}>Send secure sign-in link  →</Text>}
              </Pressable>
              {notice ? (
                <View style={[s.noticeBox, noticeTone === 'error' ? s.noticeError : s.noticeSuccess]}>
                  <Text style={[s.notice, noticeTone === 'error' && s.noticeErrorText]}>{notice}</Text>
                </View>
              ) : null}
              <View style={s.authDivider} />
              <Text style={s.privacy}>By continuing, you agree to use ORYN Craft responsibly. We never sell your account data.</Text>
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={s.landing}>
            <View style={[s.hero, mobile && s.heroMobile, { flexDirection: mobile ? 'column' : 'row' }]}>
              <View style={s.heroCopy}>
                <View style={s.eyebrow}><View style={s.dot} /><Text style={s.eyebrowText}>THE CREATOR WORKSPACE, REIMAGINED</Text></View>
                <Text style={[s.heroTitle, { fontSize: mobile ? 44 : 64, lineHeight: mobile ? 47 : 68 }]}>
                  Make room for{mobile ? ' ' : '\n'}your <Text style={s.heroAccent}>best ideas.</Text>
                </Text>
                <Text style={s.heroDescription}>Capture prompts, organise references and build a body of work you can return to from any device. Private by default, ready to share when you are.</Text>
                <View style={s.heroActions}>
                  <Pressable onPress={() => openPublicPage(true)} style={[s.primaryButton, s.heroButton]}>
                    <Text style={s.primaryText}>Create your free space  →</Text>
                  </Pressable>
                  <Text style={s.heroMeta}>Free to start · No password required</Text>
                </View>
                <View style={s.trustRow}>
                  <View style={s.trustPill}><Text style={s.trustIcon}>✓</Text><Text style={s.trustItem}>Cloud synced</Text></View>
                  <View style={s.trustPill}><Text style={s.trustIcon}>✓</Text><Text style={s.trustItem}>Private drafts</Text></View>
                  <View style={s.trustPill}><Text style={s.trustIcon}>✓</Text><Text style={s.trustItem}>Web + Android</Text></View>
                </View>
              </View>

              <View style={[s.previewWrap, mobile && s.previewWrapMobile]}>
                <View style={s.previewGlow} />
                <View style={s.previewCard}>
                  <View style={s.previewTop}>
                    <View style={s.previewDots}><View style={[s.previewDot, s.previewDotOne]} /><View style={[s.previewDot, s.previewDotTwo]} /><View style={[s.previewDot, s.previewDotThree]} /></View>
                    <Text style={s.previewLabel}>DEMO WORKSPACE</Text>
                    <View style={s.previewAvatar}><Text style={s.previewAvatarText}>M</Text></View>
                  </View>
                  <View style={[s.previewBody, mobile && s.previewBodyMobile]}>
                    <Text style={s.previewOverline}>GOOD IDEAS LIVE HERE</Text>
                    <Text style={s.previewHeading}>Your creative library</Text>
                    <Text style={s.previewSub}>A little more organised. A lot more useful.</Text>
                    <View style={s.previewStats}>
                      <View style={s.stat}><Text style={s.statNumber}>128</Text><Text style={s.statLabel}>PROMPTS</Text></View>
                      <View style={s.stat}><Text style={s.statNumber}>12</Text><Text style={s.statLabel}>COLLECTIONS</Text></View>
                      <View style={s.stat}><Text style={s.statNumber}>08</Text><Text style={s.statLabel}>PUBLISHED</Text></View>
                    </View>
                    <View style={s.previewPrompt}>
                      <View style={s.promptIcon}><Text style={s.promptIconText}>✦</Text></View>
                      <View style={s.promptCopy}><Text style={s.promptTitle}>Editorial portrait direction</Text><Text style={s.promptSub}>IMAGES · UPDATED JUST NOW</Text></View>
                      <Text style={s.promptStar}>☆</Text>
                    </View>
                    <View style={s.previewPrompt}>
                      <View style={[s.promptIcon, s.promptIconGreen]}><Text style={[s.promptIconText, s.promptIconTextGreen]}>⌘</Text></View>
                      <View style={s.promptCopy}><Text style={s.promptTitle}>Product launch framework</Text><Text style={s.promptSub}>BUSINESS · PRIVATE DRAFT</Text></View>
                      <Text style={s.promptStar}>☆</Text>
                    </View>
                    <View style={s.previewFooter}><Text style={s.previewFooterText}>SYNCED WITH YOUR CLOUD</Text><Text style={s.previewCheck}>✓</Text></View>
                  </View>
                </View>
                {!mobile ? (
                  <View style={s.floatTag}><Text style={s.floatTagIcon}>✧</Text><View><Text style={s.floatTagTitle}>Your ideas, in sync</Text><Text style={s.floatTagSub}>Web + Android</Text></View></View>
                ) : null}
              </View>
            </View>

            <View style={s.workflowStrip}>
              <Text style={s.workflowLabel}>ONE SIMPLE CREATIVE FLOW</Text>
              <View style={[s.workflowSteps, mobile && s.workflowStepsMobile]}>
                <FlowStep number="01" title="Capture" copy="Save the thought before it disappears." />
                <Text style={s.flowArrow}>→</Text>
                <FlowStep number="02" title="Organise" copy="Use tags, categories and collections." />
                <Text style={s.flowArrow}>→</Text>
                <FlowStep number="03" title="Create" copy="Build on your strongest directions." />
                <Text style={s.flowArrow}>→</Text>
                <FlowStep number="04" title="Share" copy="Publish only when the work is ready." />
              </View>
            </View>

            <View style={s.featureSection}>
              <Text style={s.sectionKicker}>BUILT FOR THE WAY IDEAS ACTUALLY GROW</Text>
              <Text style={[s.sectionTitle, mobile && s.sectionTitleMobile]}>Less clutter. More creative momentum.</Text>
              <Text style={s.sectionIntro}>Everything you need to move from a rough thought to a reusable creative library, without turning your process into admin.</Text>
              <View style={[s.features, { flexDirection: mobile ? 'column' : 'row' }]}>
                <Feature number="01" icon="✦" title="A library that stays useful" body="Save prompts with categories, tags, collections, favourites and version history." />
                <Feature number="02" icon="↗" title="Create without friction" body="Draft privately, attach references and continue your work from any supported device." />
                <Feature number="03" icon="◎" title="Share on your terms" body="Keep work private while it is forming, then publish selected pieces to the creator community." />
              </View>
            </View>

            <View style={[s.bottomCta, mobile && s.bottomCtaMobile]}>
              <View style={s.bottomGlow} />
              <Text style={s.bottomKicker}>YOUR NEXT GOOD IDEA NEEDS A HOME</Text>
              <Text style={[s.bottomTitle, mobile && s.bottomTitleMobile]}>Start with one prompt. Build from there.</Text>
              <Text style={s.bottomCopy}>Create your free ORYN space and keep your creative work close.</Text>
              <Pressable onPress={() => openPublicPage(true)} style={s.ctaButton}><Text style={s.ctaButtonText}>Get started for free  →</Text></Pressable>
            </View>

            <View style={s.footerRow}>
              <View style={s.brand}><View style={s.footerMark}><Text style={s.footerMarkText}>O</Text></View><Text style={s.footerBrand}>ORYN CRAFT</Text></View>
              <Text style={s.footer}>© ORYN CRAFT · YOUR CREATIVE CLOUD</Text>
            </View>
          </ScrollView>
        )}
      </View>
    );
  }

  const items: { id: Section; label: string; icon: string }[] = [
    { id: 'workspace', label: 'My workspace', icon: '▦' },
    { id: 'discover', label: 'Discover creators', icon: '◉' },
    { id: 'profile', label: 'My profile', icon: '◌' },
  ];

  return (
    <View style={s.appShell}>
      {mobile ? (
        <View style={s.mobileTop}>
          <Pressable style={s.brand} onPress={() => setSection('workspace')}><View style={s.logoMark}><Text style={s.logoGlyph}>O</Text></View><Text style={s.brandName}>ORYN CRAFT</Text></Pressable>
          <Pressable accessibilityLabel="Toggle navigation" onPress={() => setMenuOpen((value) => !value)} style={s.menuButton}><Text style={s.menuGlyph}>{menuOpen ? '×' : '☰'}</Text></Pressable>
        </View>
      ) : null}
      {mobile && menuOpen ? (
        <View style={s.mobileMenu}>
          {items.map((item) => <NavButton key={item.id} item={item} active={section === item.id} onPress={() => { setSection(item.id); setMenuOpen(false); }} compact={false} />)}
          <Pressable onPress={() => void signOut()} style={s.signOut}><Text style={s.signOutText}>↪  Sign out</Text></Pressable>
        </View>
      ) : null}
      {!mobile ? (
        <View style={[s.sidebar, { width: compact ? 82 : 248 }]}>
          <Pressable style={[s.brand, s.sideBrand]} onPress={() => setSection('workspace')}><View style={s.logoMark}><Text style={s.logoGlyph}>O</Text></View>{!compact ? <View><Text style={s.brandName}>ORYN CRAFT</Text><Text style={s.brandSub}>CREATOR CLOUD</Text></View> : null}</Pressable>
          {!compact ? <Text style={s.sideLabel}>YOUR SPACE</Text> : null}
          {items.map((item) => <NavButton key={item.id} item={item} active={section === item.id} onPress={() => setSection(item.id)} compact={compact} />)}
          <View style={s.spacer} />
          {!compact ? <View style={s.sideTip}><Text style={s.sideTipIcon}>✧</Text><Text style={s.sideTipTitle}>Keep creating.</Text><Text style={s.sideTipCopy}>Your ideas are saved to your cloud library.</Text></View> : null}
          <View style={s.sideUser}>
            <View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email || 'M').slice(0, 1).toUpperCase()}</Text></View>
            {!compact ? <View style={s.userDetails}><Text numberOfLines={1} style={s.userEmail}>{session.user.email}</Text><Text style={s.userPlan}>FREE ACCOUNT</Text></View> : null}
            <Pressable accessibilityLabel="Sign out" onPress={() => void signOut()}><Text style={s.signOutIcon}>↪</Text></Pressable>
          </View>
        </View>
      ) : null}
      <View style={s.appMain}>
        {!mobile ? (
          <View style={s.appTopbar}>
            <View><Text style={s.appTopTitle}>{items.find((item) => item.id === section)?.label}</Text><Text style={s.appTopSub}>Your creative space, all in one place.</Text></View>
            <View style={s.topbarRight}><View style={s.syncPill}><View style={s.dot} /><Text style={s.syncText}>CLOUD CONNECTED</Text></View><View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email || 'M').slice(0, 1).toUpperCase()}</Text></View></View>
          </View>
        ) : null}
        <View style={s.appContent}>{section === 'workspace' ? <CloudOnlyApp /> : <AccountHub dark localPrompts={[]} openProfile={section === 'profile'} />}</View>
        {mobile ? <View style={s.bottomNav}>{items.map((item) => <NavButton key={item.id} item={item} active={section === item.id} onPress={() => setSection(item.id)} compact={false} />)}</View> : null}
      </View>
    </View>
  );
}

function Feature({ number, icon, title, body }: { number: string; icon: string; title: string; body: string }) {
  return (
    <View style={s.featureCard}>
      <View style={s.featureTop}><View style={s.featureIcon}><Text style={s.featureIconText}>{icon}</Text></View><Text style={s.featureNumber}>{number}</Text></View>
      <Text style={s.featureTitle}>{title}</Text>
      <Text style={s.featureBody}>{body}</Text>
    </View>
  );
}

function FlowStep({ number, title, copy }: { number: string; title: string; copy: string }) {
  return <View style={s.flowStep}><Text style={s.flowNumber}>{number}</Text><Text style={s.flowTitle}>{title}</Text><Text style={s.flowCopy}>{copy}</Text></View>;
}

function NavButton({ item, active, onPress, compact }: { item: { id: string; label: string; icon: string }; active: boolean; onPress: () => void; compact: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.navItem, active && s.navActive, compact && s.navCompact]}>
      <Text style={[s.navIcon, active && s.navIconActive]}>{item.icon}</Text>
      {!compact ? <Text style={[s.navLabel, active && s.navLabelActive]}>{item.label}</Text> : null}
      {active && !compact ? <View style={s.navIndicator} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FBFAFC' },
  loading: { flex: 1, backgroundColor: '#FBFAFC', alignItems: 'center', justifyContent: 'center', gap: 14 },
  loadingMark: { width: 48, height: 48, borderRadius: 15, backgroundColor: ink, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  loadingGlyph: { color: '#DCCBFF', fontSize: 29, fontWeight: '900' },
  muted: { color: muted, fontSize: 13 },
  publicHeader: { height: 82, paddingHorizontal: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#EBE7EF', backgroundColor: 'rgba(255,255,255,0.96)' },
  publicHeaderMobile: { height: 68, paddingHorizontal: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  logoMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: ink, alignItems: 'center', justifyContent: 'center' },
  logoMarkMobile: { width: 34, height: 34, borderRadius: 11 },
  logoGlyph: { color: '#D9C9FF', fontSize: 24, fontWeight: '900' },
  brandName: { fontSize: 14, fontWeight: '900', letterSpacing: 1.5, color: ink },
  brandSub: { fontSize: 8, fontWeight: '800', letterSpacing: 1.6, color: '#948BA2', marginTop: 3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerNote: { fontSize: 11, color: '#8A8396', marginRight: 10 },
  outlineButton: { borderWidth: 1, borderColor: '#DED8E6', paddingHorizontal: 17, paddingVertical: 12, borderRadius: 12, backgroundColor: '#FFFFFF' },
  outlineText: { fontSize: 11, fontWeight: '800', color: ink },
  primaryButton: { minHeight: 44, backgroundColor: ink, paddingHorizontal: 19, paddingVertical: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.2 },
  fullButton: { width: '100%', marginTop: 14 },
  disabled: { opacity: 0.55 },
  landing: { paddingBottom: 28 },
  hero: { maxWidth: 1240, width: '100%', alignSelf: 'center', paddingHorizontal: 38, paddingTop: 72, paddingBottom: 78, alignItems: 'center', gap: 48 },
  heroMobile: { paddingHorizontal: 20, paddingTop: 46, paddingBottom: 52, gap: 42 },
  heroCopy: { flex: 1, minWidth: 0 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 20 },
  dot: { width: 7, height: 7, borderRadius: 9, backgroundColor: purple },
  eyebrowText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.55, color: '#7E718F' },
  heroTitle: { fontWeight: '900', letterSpacing: -2.8, color: ink },
  heroAccent: { color: '#8156D9' },
  heroDescription: { fontSize: 16, lineHeight: 27, color: '#706979', maxWidth: 510, marginTop: 22 },
  heroActions: { marginTop: 29, gap: 11, alignItems: 'flex-start' },
  heroButton: { paddingHorizontal: 23, minHeight: 48 },
  heroMeta: { fontSize: 10, color: '#8C8494' },
  trustRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 32 },
  trustPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F2EEF7' },
  trustIcon: { fontSize: 9, color: '#5E9D7C', fontWeight: '900' },
  trustItem: { fontSize: 9, color: '#6E6678', fontWeight: '800' },
  previewWrap: { flex: 1, width: '100%', maxWidth: 520, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingVertical: 14 },
  previewWrapMobile: { maxWidth: 500 },
  previewGlow: { position: 'absolute', width: '94%', height: '88%', backgroundColor: '#E5D9FF', borderRadius: 220, opacity: 0.74 },
  previewCard: { width: '94%', backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#E7E0ED', overflow: 'hidden', shadowColor: '#46345E', shadowOpacity: 0.16, shadowRadius: 34, shadowOffset: { width: 0, height: 20 }, elevation: 8 },
  previewTop: { height: 54, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#F0ECF3', gap: 13 },
  previewDots: { flexDirection: 'row', gap: 5 },
  previewDot: { width: 7, height: 7, borderRadius: 7 },
  previewDotOne: { backgroundColor: '#E78B8B' },
  previewDotTwo: { backgroundColor: '#E9C16F' },
  previewDotThree: { backgroundColor: '#75BF9D' },
  previewLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1.5, color: '#9B93A6', flex: 1 },
  previewAvatar: { width: 26, height: 26, borderRadius: 20, backgroundColor: '#E9E0FA', alignItems: 'center', justifyContent: 'center' },
  previewAvatarText: { fontSize: 10, fontWeight: '900', color: '#7654B6' },
  previewBody: { padding: 22 },
  previewBodyMobile: { padding: 16 },
  previewOverline: { fontSize: 8, fontWeight: '900', letterSpacing: 1.6, color: '#8562C7' },
  previewHeading: { fontSize: 23, fontWeight: '900', color: ink, marginTop: 8, letterSpacing: -0.5 },
  previewSub: { fontSize: 10, color: '#918A9B', marginTop: 5 },
  previewStats: { flexDirection: 'row', gap: 8, marginTop: 22, marginBottom: 15 },
  stat: { flex: 1, backgroundColor: '#F8F6FA', borderRadius: 12, padding: 11 },
  statNumber: { fontSize: 20, fontWeight: '900', color: ink },
  statLabel: { fontSize: 7, fontWeight: '900', letterSpacing: 0.8, color: '#938B9E', marginTop: 4 },
  previewPrompt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#EFEAF2', borderRadius: 12, padding: 10, marginTop: 9 },
  promptCopy: { flex: 1, minWidth: 0 },
  promptIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EEE7FC', alignItems: 'center', justifyContent: 'center' },
  promptIconGreen: { backgroundColor: '#DDF3E9' },
  promptIconText: { fontSize: 15, color: '#8262C6' },
  promptIconTextGreen: { color: '#398D70' },
  promptTitle: { fontSize: 10, fontWeight: '800', color: '#292334' },
  promptSub: { fontSize: 7, color: '#9A93A4', letterSpacing: 0.7, marginTop: 4 },
  promptStar: { fontSize: 18, color: '#B2AABC' },
  previewFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 17, paddingTop: 13, borderTopWidth: 1, borderColor: '#F0EDF4' },
  previewFooterText: { fontSize: 7, fontWeight: '900', letterSpacing: 1.1, color: '#9A92A4' },
  previewCheck: { fontSize: 12, color: '#50A987', fontWeight: '900' },
  floatTag: { position: 'absolute', right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#E9E2F0', shadowColor: '#44345E', shadowOpacity: 0.13, shadowRadius: 16, elevation: 4 },
  floatTagIcon: { fontSize: 21, color: '#8D6AD8' },
  floatTagTitle: { fontSize: 10, fontWeight: '900', color: ink },
  floatTagSub: { fontSize: 8, color: '#938A9E', marginTop: 3 },
  workflowStrip: { backgroundColor: ink, paddingHorizontal: 30, paddingVertical: 40, alignItems: 'center' },
  workflowLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 2, color: '#A992D3', marginBottom: 26 },
  workflowSteps: { width: '100%', maxWidth: 1100, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  workflowStepsMobile: { flexWrap: 'wrap', gap: 10 },
  flowStep: { flex: 1, minWidth: 145, maxWidth: 220 },
  flowNumber: { fontSize: 8, fontWeight: '900', letterSpacing: 1.4, color: '#8B6AC8' },
  flowTitle: { fontSize: 15, fontWeight: '900', color: '#FFFFFF', marginTop: 6 },
  flowCopy: { fontSize: 10, lineHeight: 16, color: '#AAA1B5', marginTop: 5 },
  flowArrow: { fontSize: 16, color: '#544960' },
  featureSection: { backgroundColor: '#F2EFF6', paddingHorizontal: 30, paddingVertical: 72, alignItems: 'center' },
  sectionKicker: { fontSize: 8, fontWeight: '900', letterSpacing: 1.9, color: '#8163B8', textAlign: 'center' },
  sectionTitle: { fontSize: 34, lineHeight: 40, fontWeight: '900', letterSpacing: -1.2, color: ink, marginTop: 12, textAlign: 'center' },
  sectionTitleMobile: { fontSize: 29, lineHeight: 34 },
  sectionIntro: { maxWidth: 580, fontSize: 12, lineHeight: 20, color: '#777080', marginTop: 13, marginBottom: 30, textAlign: 'center' },
  features: { maxWidth: 1180, width: '100%', gap: 15 },
  featureCard: { flex: 1, minHeight: 210, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6E0EA', borderRadius: 18, padding: 23 },
  featureTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  featureIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EFE8FA', alignItems: 'center', justifyContent: 'center' },
  featureIconText: { fontSize: 18, color: '#805DC6' },
  featureNumber: { fontSize: 9, fontWeight: '900', letterSpacing: 1.2, color: '#BBB3C4' },
  featureTitle: { fontSize: 15, fontWeight: '900', color: ink, marginTop: 21 },
  featureBody: { fontSize: 11, lineHeight: 19, color: '#787180', marginTop: 9 },
  bottomCta: { marginHorizontal: 24, marginTop: 44, paddingHorizontal: 35, paddingVertical: 54, borderRadius: 24, backgroundColor: ink, alignItems: 'center', overflow: 'hidden' },
  bottomCtaMobile: { marginHorizontal: 16, paddingHorizontal: 20, paddingVertical: 42 },
  bottomGlow: { position: 'absolute', width: 480, height: 240, borderRadius: 240, backgroundColor: '#6F4AA9', opacity: 0.2, top: -150 },
  bottomKicker: { fontSize: 8, fontWeight: '900', letterSpacing: 1.9, color: '#A88AD5', textAlign: 'center' },
  bottomTitle: { fontSize: 32, lineHeight: 38, fontWeight: '900', color: '#FFFFFF', marginTop: 13, textAlign: 'center', letterSpacing: -0.8 },
  bottomTitleMobile: { fontSize: 26, lineHeight: 31 },
  bottomCopy: { fontSize: 11, color: '#BEB5C8', marginTop: 10, marginBottom: 22, textAlign: 'center' },
  ctaButton: { minHeight: 45, backgroundColor: '#FFFFFF', paddingHorizontal: 20, paddingVertical: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ctaButtonText: { fontSize: 11, fontWeight: '900', color: ink },
  footerRow: { minHeight: 90, paddingHorizontal: 30, flexDirection: 'row', flexWrap: 'wrap', gap: 18, alignItems: 'center', justifyContent: 'space-between' },
  footerMark: { width: 28, height: 28, borderRadius: 9, backgroundColor: ink, alignItems: 'center', justifyContent: 'center' },
  footerMarkText: { color: '#D9C9FF', fontSize: 17, fontWeight: '900' },
  footerBrand: { fontSize: 11, fontWeight: '900', letterSpacing: 1.4, color: ink },
  footer: { fontSize: 8, letterSpacing: 1.3, color: '#9A92A3' },
  authPage: { flexGrow: 1, minHeight: 650, padding: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 72, backgroundColor: '#F3EFF7' },
  authPageMobile: { padding: 20, paddingVertical: 38, flexDirection: 'column', gap: 22, justifyContent: 'flex-start' },
  authVisual: { flex: 1, minWidth: 270, maxWidth: 480 },
  authVisualMobile: { width: '100%', minWidth: 0, maxWidth: 440, flex: 0 },
  authTitle: { fontSize: 46, lineHeight: 51, fontWeight: '900', letterSpacing: -1.8, color: ink },
  authTitleMobile: { fontSize: 31, lineHeight: 35, letterSpacing: -1 },
  authCopy: { fontSize: 13, lineHeight: 23, color: '#716A79', marginTop: 18 },
  authPoints: { gap: 13, marginTop: 28 },
  point: { fontSize: 11, color: '#5D566A', fontWeight: '700' },
  authCard: { width: '100%', maxWidth: 430, padding: 30, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5DFE9', borderRadius: 21, shadowColor: '#40334F', shadowOpacity: 0.09, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 5 },
  authCardMobile: { padding: 22 },
  cardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EFE8FA', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  cardIconText: { fontSize: 18, color: '#7652BD', fontWeight: '900' },
  cardKicker: { fontSize: 8, fontWeight: '900', letterSpacing: 1.7, color: '#8060C3' },
  cardTitle: { fontSize: 25, fontWeight: '900', color: ink, marginTop: 10, letterSpacing: -0.5 },
  cardCopy: { fontSize: 11, lineHeight: 18, color: '#7F7789', marginTop: 9 },
  fieldLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1.2, color: '#696173', marginTop: 25, marginBottom: 8 },
  emailInput: { height: 50, borderWidth: 1, borderColor: '#DCD5E3', borderRadius: 11, paddingHorizontal: 14, color: ink, fontSize: 13, backgroundColor: '#FCFBFD' },
  noticeBox: { marginTop: 14, padding: 12, borderRadius: 10, borderWidth: 1 },
  noticeSuccess: { backgroundColor: '#EDF8F2', borderColor: '#CCE9DA' },
  noticeError: { backgroundColor: '#FFF1F2', borderColor: '#F4D1D6' },
  notice: { fontSize: 10, lineHeight: 16, color: '#377A5D' },
  noticeErrorText: { color: '#9B4652' },
  authDivider: { height: 1, backgroundColor: '#EEE9F1', marginTop: 22 },
  privacy: { fontSize: 9, lineHeight: 15, color: '#9991A1', textAlign: 'center', marginTop: 17 },
  appShell: { flex: 1, flexDirection: 'row', backgroundColor: '#F6F4F9' },
  sidebar: { backgroundColor: '#FFFFFF', borderRightWidth: 1, borderColor: '#EAE6EF', paddingHorizontal: 13, paddingTop: 20, paddingBottom: 15 },
  sideBrand: { paddingHorizontal: 5, marginBottom: 37 },
  sideLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1.6, color: '#A49BAF', marginLeft: 10, marginBottom: 12 },
  navItem: { height: 46, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6, position: 'relative' },
  navActive: { backgroundColor: '#F0EBF9' },
  navCompact: { justifyContent: 'center', paddingHorizontal: 0 },
  navIcon: { fontSize: 17, color: '#8C8497', width: 20, textAlign: 'center' },
  navIconActive: { color: '#7856BE' },
  navLabel: { fontSize: 10, fontWeight: '700', color: '#756E80' },
  navLabelActive: { color: '#60439E', fontWeight: '900' },
  navIndicator: { position: 'absolute', left: 0, top: 11, bottom: 11, width: 3, borderRadius: 3, backgroundColor: '#8E6AD6' },
  spacer: { flex: 1 },
  sideTip: { backgroundColor: '#F5F1FB', borderRadius: 14, padding: 14, marginBottom: 17 },
  sideTipIcon: { fontSize: 19, color: '#8969CF' },
  sideTipTitle: { fontSize: 11, fontWeight: '900', color: ink, marginTop: 7 },
  sideTipCopy: { fontSize: 9, lineHeight: 15, color: '#877F92', marginTop: 5 },
  sideUser: { borderTopWidth: 1, borderColor: '#EEEAF2', paddingTop: 15, flexDirection: 'row', alignItems: 'center', gap: 9 },
  userAvatar: { width: 32, height: 32, borderRadius: 20, backgroundColor: '#E9E1F7', alignItems: 'center', justifyContent: 'center' },
  userAvatarText: { fontSize: 11, fontWeight: '900', color: '#7657B7' },
  userDetails: { flex: 1 },
  userEmail: { fontSize: 9, fontWeight: '800', color: '#40394B' },
  userPlan: { fontSize: 7, color: '#9C94A6', letterSpacing: 1, marginTop: 3 },
  signOutIcon: { fontSize: 17, color: '#8B8297', padding: 5 },
  appMain: { flex: 1, minWidth: 0 },
  appTopbar: { height: 76, paddingHorizontal: 27, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#EAE6EF', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appTopTitle: { fontSize: 16, fontWeight: '900', color: ink },
  appTopSub: { fontSize: 9, color: '#938B9E', marginTop: 4 },
  topbarRight: { flexDirection: 'row', alignItems: 'center', gap: 17 },
  syncPill: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#EFF8F3', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20 },
  syncText: { fontSize: 7, fontWeight: '900', letterSpacing: 1, color: '#4B9474' },
  appContent: { flex: 1, minHeight: 0 },
  mobileTop: { height: 58, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#EAE6EF', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuButton: { padding: 8 },
  menuGlyph: { fontSize: 20, color: ink },
  mobileMenu: { backgroundColor: '#FFFFFF', padding: 12, borderBottomWidth: 1, borderColor: '#EAE6EF' },
  signOut: { padding: 12 },
  signOutText: { fontSize: 10, fontWeight: '800', color: '#8A5260' },
  bottomNav: { height: 65, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: '#EAE6EF', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 5 },
});
