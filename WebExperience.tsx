import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from './src/backend/client';
import GoogleSignInButton from './src/backend/GoogleSignInButton';
import {
  sendFirebasePasswordReset,
  signInWithFirebasePassword,
  signOutFromBothAuthProviders,
  signUpWithFirebasePassword,
  subscribeToFirebaseAuth,
} from './src/backend/firebaseAuth';
import CloudOnlyApp from './CloudOnlyApp';
import AccountHub from './src/backend/AccountHub';

type Section = 'workspace' | 'discover' | 'profile';
const purple = '#A98AF5';
const ink = '#171322';
const muted = '#817A91';

export default function WebExperience() {
  const { width } = useWindowDimensions();
  const mobile = width < 760;
  const compact = width >= 760 && width < 1120;
  const [session, setSession] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [authPage, setAuthPage] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authProvider, setAuthProvider] = useState<'supabase'|'firebase'>('supabase');
  const [authMode, setAuthMode] = useState<'signin'|'signup'>('signin');
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [section, setSection] = useState<Section>('workspace');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(current => data.session || (current?.provider === 'firebase' ? current : null));
      setChecking(false);
    }).catch(() => setChecking(false));
    const unsubscribeFirebase = subscribeToFirebaseAuth(user => {
      if (user) setSession({ user: { id: user.uid, email: user.email }, provider: 'firebase' });
      else setSession(current => current?.provider === 'firebase' ? null : current);
      setChecking(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(current => next || (current?.provider === 'firebase' ? current : null));
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
    });
    return () => { unsubscribeFirebase(); data.subscription.unsubscribe(); };
  }, []);

  async function submitEmailAuth() {
    if (!email.trim() || !password) { setNotice('Enter your email and password.'); return; }
    if (authMode === 'signup' && password.length < 8) { setNotice('Use a password with at least 8 characters.'); return; }
    if (authMode === 'signup' && password !== confirmPassword) { setNotice('Your passwords do not match.'); return; }
    setAuthBusy(true);
    setNotice('');
    try {
      if (authProvider === 'firebase') {
        const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
        if (authMode === 'signup') {
          await signUpWithFirebasePassword(email, password);
          setNotice('Your Firebase account is ready. Check your inbox to verify your email address.');
        } else {
          await signInWithFirebasePassword(email, password);
        }
      } else if (authMode === 'signup') {
        const { data, error } = await getSupabase().auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
        });
        if (error) throw error;
        if (!data.session) setNotice('Supabase account created. Check your email to confirm your address, then sign in.');
      } else {
        const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Authentication failed. Please try again.');
    } finally { setAuthBusy(false); }
  }

  async function sendSupabaseMagicLink() {
    if (!email.trim()) { setNotice('Enter your email address first.'); return; }
    setAuthBusy(true);
    setNotice('');
    try {
      const { error } = await getSupabase().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined, shouldCreateUser: false },
      });
      if (error) throw error;
      setNotice('Your Supabase sign-in link has been sent. Check your inbox.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not send your sign-in link.');
    } finally { setAuthBusy(false); }
  }

  async function resetEmailPassword() {
    if (!email.trim()) { setNotice('Enter your email address first.'); return; }
    setAuthBusy(true);
    setNotice('');
    try {
      if (authProvider === 'firebase') {
        await sendFirebasePasswordReset(email);
        setNotice('Firebase has sent a password reset email. Follow its link to choose a new password.');
      } else {
        const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
          redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        });
        if (error) throw error;
        setNotice('Supabase password reset email sent. Follow the link to choose a new password.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not send the password reset email.');
    } finally { setAuthBusy(false); }
  }

  async function updateSupabasePassword() {
    if (newPassword.length < 8) { setNotice('Use a password with at least 8 characters.'); return; }
    setAuthBusy(true);
    try {
      const { error } = await getSupabase().auth.updateUser({ password: newPassword });
      if (error) throw error;
      setPasswordRecovery(false);
      setNewPassword('');
      setNotice('Your Supabase password has been updated.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update your password.');
    } finally { setAuthBusy(false); }
  }

  async function signOut() {
    await signOutFromBothAuthProviders();
    setSection('workspace');
  }

  if (checking) return <View style={s.loading}><ActivityIndicator color={purple} size="large"/><Text style={s.muted}>Preparing your cloud workspace…</Text></View>;

  if (passwordRecovery) return <View style={s.page}><View style={s.authCard}><Text style={s.cardTitle}>Choose a new Supabase password</Text><Text style={s.cardCopy}>Your recovery link is verified. Set a new password to finish.</Text><Text style={s.fieldLabel}>NEW PASSWORD</Text><TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor="#8F879C" style={s.emailInput}/><Pressable disabled={authBusy} onPress={updateSupabasePassword} style={[s.primaryButton,s.fullButton,authBusy&&s.disabled]}><Text style={s.primaryText}>{authBusy?'Updating…':'Update password'}</Text></Pressable>{notice?<Text style={s.notice}>{notice}</Text>:null}</View></View>;

  if (!session) {
    return <View style={s.page}>
      <View style={s.publicHeader}>
        <Pressable style={s.brand} onPress={() => setAuthPage(false)}><View style={s.logoMark}><Text style={s.logoGlyph}>O</Text></View><View><Text style={s.brandName}>ORYN CRAFT</Text><Text style={s.brandSub}>YOUR CREATIVE CLOUD</Text></View></Pressable>
        <View style={s.headerActions}>
          {!mobile ? <Text style={s.headerNote}>One library. Every device.</Text> : null}
          <Pressable style={s.outlineButton} onPress={() => setAuthPage(true)}><Text style={s.outlineText}>Sign in</Text></Pressable>
          <Pressable style={s.primaryButton} onPress={() => setAuthPage(true)}><Text style={s.primaryText}>Get started</Text></Pressable>
        </View>
      </View>
      {authPage ? <ScrollView contentContainerStyle={s.authPage}>
        <View style={s.authVisual}>
          <View style={s.eyebrow}><View style={s.dot}/><Text style={s.eyebrowText}>A calmer home for your ideas</Text></View>
          <Text style={s.authTitle}>Your creative work,{"\n"}always within reach.</Text>
          <Text style={s.authCopy}>Sign in once and keep your prompts, collections and creator work in sync across web and Android.</Text>
          <View style={s.authPoints}><Text style={s.point}>✦  Private cloud drafts</Text><Text style={s.point}>✦  One account across devices</Text><Text style={s.point}>✦  Publish when you are ready</Text></View>
        </View>
        <View style={s.authCard}>
          <Text style={s.cardKicker}>WELCOME TO ORYN</Text>
          <Text style={s.cardTitle}>{authMode === 'signup' ? 'Create your account' : 'Sign in to your space'}</Text>
          <Text style={s.cardCopy}>{authProvider==='firebase'?'Firebase email accounts also get a matching Supabase session so your existing cloud library and creator features work.':'Supabase manages this email account and its session. Google sign-in is handled by Firebase.'}</Text>
          <GoogleSignInButton onError={error => setNotice(error.message)} style={s.fullButton}/>
          <Text style={[s.fieldLabel,{textAlign:'center'}]}>OR USE EMAIL & PASSWORD</Text>
          <View style={{flexDirection:'row',gap:8,marginBottom:12}}>
            <Pressable onPress={()=>{setAuthProvider('supabase');setNotice('')}} style={[s.outlineButton,{flex:1,justifyContent:'center',borderColor:authProvider==='supabase'?purple:'#DDD6E6'}]}><Text style={s.outlineText}>Supabase</Text></Pressable>
            <Pressable onPress={()=>{setAuthProvider('firebase');setNotice('')}} style={[s.outlineButton,{flex:1,justifyContent:'center',borderColor:authProvider==='firebase'?purple:'#DDD6E6'}]}><Text style={s.outlineText}>Firebase</Text></Pressable>
          </View>
          <View style={{flexDirection:'row',gap:8,marginBottom:10}}>
            <Pressable onPress={()=>{setAuthMode('signin');setNotice('')}} style={[s.outlineButton,{flex:1,justifyContent:'center'}]}><Text style={s.outlineText}>Sign In</Text></Pressable>
            <Pressable onPress={()=>{setAuthMode('signup');setNotice('')}} style={[s.outlineButton,{flex:1,justifyContent:'center'}]}><Text style={s.outlineText}>Sign Up</Text></Pressable>
          </View>
          <Text style={s.fieldLabel}>EMAIL ADDRESS</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="you@example.com" placeholderTextColor="#8F879C" style={s.emailInput}/>
          <Text style={s.fieldLabel}>PASSWORD</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor="#8F879C" style={s.emailInput}/>
          {authMode==='signup'?<><Text style={s.fieldLabel}>CONFIRM PASSWORD</Text><TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" placeholder="Repeat your password" placeholderTextColor="#8F879C" style={s.emailInput}/></>:null}
          <Pressable disabled={authBusy} onPress={submitEmailAuth} style={[s.primaryButton,s.fullButton,authBusy&&s.disabled]}><Text style={s.primaryText}>{authBusy?'Please wait…':authMode==='signup'?'Create account  →':'Sign in  →'}</Text></Pressable>
          {authMode==='signin'?<Pressable disabled={authBusy} onPress={resetEmailPassword}><Text style={s.backLink}>Forgot password?</Text></Pressable>:null}
          {authMode==='signin' && authProvider==='supabase'?<Pressable disabled={authBusy} onPress={sendSupabaseMagicLink}><Text style={s.backLink}>Or email me a sign-in link</Text></Pressable>:null}
          {notice ? <Text style={s.notice}>{notice}</Text> : null}
          <Pressable onPress={() => {setAuthPage(false);setNotice('')}}><Text style={s.backLink}>← Back to home</Text></Pressable>
          <Text style={s.privacy}>Your account and private drafts stay yours.</Text>
        </View>
      </ScrollView> : <ScrollView contentContainerStyle={s.landing}>
        <View style={[s.hero,{flexDirection:mobile?'column':'row'}]}>
          <View style={s.heroCopy}>
            <View style={s.eyebrow}><View style={s.dot}/><Text style={s.eyebrowText}>THE CREATOR WORKSPACE, REIMAGINED</Text></View>
            <Text style={[s.heroTitle,{fontSize:mobile?43:58}]}>Make space for{"\n"}your <Text style={s.heroAccent}>best ideas.</Text></Text>
            <Text style={s.heroDescription}>Capture every prompt, shape your creative library and share your work with a community — all in one beautifully organised cloud workspace.</Text>
            <View style={s.heroActions}><Pressable onPress={() => setAuthPage(true)} style={s.primaryButton}><Text style={s.primaryText}>Create your free space  →</Text></Pressable><Text style={s.heroMeta}>Free to get started · Works across devices</Text></View>
            <View style={s.trustRow}><Text style={s.trustItem}>◈  Cloud synced</Text><Text style={s.trustItem}>⌘  Creator-first</Text><Text style={s.trustItem}>◎  Made for focus</Text></View>
          </View>
          <View style={s.previewWrap}>
            <View style={s.previewGlow}/>
            <View style={s.previewCard}>
              <View style={s.previewTop}><View style={s.previewDots}><View/><View/><View/></View><Text style={s.previewLabel}>YOUR WORKSPACE</Text><Text style={s.previewAvatar}>M</Text></View>
              <View style={s.previewBody}>
                <Text style={s.previewOverline}>GOOD IDEAS LIVE HERE</Text><Text style={s.previewHeading}>Your creative library</Text><Text style={s.previewSub}>A little more organised. A lot more powerful.</Text>
                <View style={s.previewStats}><View style={s.stat}><Text style={s.statNumber}>128</Text><Text style={s.statLabel}>PROMPTS</Text></View><View style={s.stat}><Text style={s.statNumber}>12</Text><Text style={s.statLabel}>COLLECTIONS</Text></View><View style={s.stat}><Text style={s.statNumber}>08</Text><Text style={s.statLabel}>PUBLISHED</Text></View></View>
                <View style={s.previewPrompt}><View style={s.promptIcon}><Text style={s.promptIconText}>✦</Text></View><View style={{flex:1}}><Text style={s.promptTitle}>Editorial portrait direction</Text><Text style={s.promptSub}>IMAGES · UPDATED JUST NOW</Text></View><Text style={s.promptStar}>☆</Text></View>
                <View style={s.previewPrompt}><View style={[s.promptIcon,{backgroundColor:'#DDF3E9'}]}><Text style={[s.promptIconText,{color:'#398D70'}]}>⌘</Text></View><View style={{flex:1}}><Text style={s.promptTitle}>Product launch framework</Text><Text style={s.promptSub}>BUSINESS · PRIVATE DRAFT</Text></View><Text style={s.promptStar}>☆</Text></View>
                <View style={s.previewFooter}><Text style={s.previewFooterText}>SYNCED WITH YOUR CLOUD</Text><Text style={s.previewCheck}>✓</Text></View>
              </View>
            </View>
            <View style={s.floatTag}><Text style={s.floatTagIcon}>✧</Text><View><Text style={s.floatTagTitle}>Your ideas, in sync</Text><Text style={s.floatTagSub}>Web + Android</Text></View></View>
          </View>
        </View>
        <View style={s.featureSection}>
          <Text style={s.sectionKicker}>BUILT AROUND YOUR CREATIVE FLOW</Text><Text style={s.sectionTitle}>Everything in its right place.</Text>
          <View style={[s.features,{flexDirection:mobile?'column':'row'}]}>
            <Feature icon="✦" title="A library that thinks ahead" body="Save prompts with categories, tags, collections, favourites and version history."/>
            <Feature icon="↗" title="Create without friction" body="Draft privately, attach media and keep your work available across devices."/>
            <Feature icon="◎" title="Share on your terms" body="Publish selected work to the creator community whenever you choose."/>
          </View>
        </View>
        <View style={s.bottomCta}><Text style={s.bottomTitle}>Give your ideas a home.</Text><Text style={s.bottomCopy}>Start with one prompt. Build a library that grows with you.</Text><Pressable onPress={() => setAuthPage(true)} style={s.primaryButton}><Text style={s.primaryText}>Get started for free  →</Text></Pressable></View>
        <Text style={s.footer}>© ORYN CRAFT · YOUR CREATIVE CLOUD</Text>
      </ScrollView>}
    </View>;
  }

  const items: {id:Section;label:string;icon:string}[] = [
    {id:'workspace',label:'My workspace',icon:'▦'},
    {id:'discover',label:'Discover creators',icon:'◉'},
    {id:'profile',label:'My profile',icon:'◌'},
  ];
  return <View style={s.appShell}>
    {mobile ? <View style={s.mobileTop}><Pressable style={s.brand} onPress={()=>setSection('workspace')}><View style={s.logoMark}><Text style={s.logoGlyph}>O</Text></View><Text style={s.brandName}>ORYN CRAFT</Text></Pressable><Pressable onPress={()=>setMenuOpen(v=>!v)} style={s.menuButton}><Text style={s.menuGlyph}>{menuOpen?'×':'☰'}</Text></Pressable></View> : null}
    {mobile && menuOpen ? <View style={s.mobileMenu}>{items.map(item=><NavButton key={item.id} item={item} active={section===item.id} onPress={()=>{setSection(item.id);setMenuOpen(false)}} compact={false}/>)}<Pressable onPress={signOut} style={s.signOut}><Text style={s.signOutText}>↪  Sign out</Text></Pressable></View> : null}
    {!mobile ? <View style={[s.sidebar,{width:compact?82:248}]}>
      <Pressable style={[s.brand,s.sideBrand]} onPress={()=>setSection('workspace')}><View style={s.logoMark}><Text style={s.logoGlyph}>O</Text></View>{!compact?<View><Text style={s.brandName}>ORYN CRAFT</Text><Text style={s.brandSub}>CREATOR CLOUD</Text></View>:null}</Pressable>
      {!compact?<Text style={s.sideLabel}>YOUR SPACE</Text>:null}
      {items.map(item=><NavButton key={item.id} item={item} active={section===item.id} onPress={()=>setSection(item.id)} compact={compact}/>)}
      <View style={{flex:1}}/>
      {!compact?<View style={s.sideTip}><Text style={s.sideTipIcon}>✧</Text><Text style={s.sideTipTitle}>Keep creating.</Text><Text style={s.sideTipCopy}>Your ideas are saved to your cloud library.</Text></View>:null}
      <View style={s.sideUser}><View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email||'M').slice(0,1).toUpperCase()}</Text></View>{!compact?<View style={{flex:1}}><Text numberOfLines={1} style={s.userEmail}>{session.user.email}</Text><Text style={s.userPlan}>FREE ACCOUNT</Text></View>:null}<Pressable onPress={signOut}><Text style={s.signOutIcon}>↪</Text></Pressable></View>
    </View>:null}
    <View style={s.appMain}>
      {!mobile?<View style={s.appTopbar}><View><Text style={s.appTopTitle}>{items.find(i=>i.id===section)?.label}</Text><Text style={s.appTopSub}>Your creative space, all in one place.</Text></View><View style={s.topbarRight}><View style={s.syncPill}><View style={s.dot}/><Text style={s.syncText}>CLOUD CONNECTED</Text></View><View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email||'M').slice(0,1).toUpperCase()}</Text></View></View></View>:null}
      <View style={s.appContent}>{section==='workspace'?<CloudOnlyApp/>:<AccountHub dark localPrompts={[]} openProfile={section==='profile'}/>}</View>
      {mobile?<View style={s.bottomNav}>{items.map(item=><NavButton key={item.id} item={item} active={section===item.id} onPress={()=>setSection(item.id)} compact={false}/>)}</View>:null}
    </View>
  </View>;
}

function Feature({icon,title,body}:{icon:string;title:string;body:string}) {
  return <View style={s.featureCard}><View style={s.featureIcon}><Text style={s.featureIconText}>{icon}</Text></View><Text style={s.featureTitle}>{title}</Text><Text style={s.featureBody}>{body}</Text></View>;
}
function NavButton({item,active,onPress,compact}:{item:{id:string;label:string;icon:string};active:boolean;onPress:()=>void;compact:boolean}) {
  return <Pressable onPress={onPress} style={[s.navItem,active&&s.navActive,compact&&s.navCompact]}><Text style={[s.navIcon,active&&s.navIconActive]}>{item.icon}</Text>{!compact?<Text style={[s.navLabel,active&&s.navLabelActive]}>{item.label}</Text>:null}{active&&!compact?<View style={s.navIndicator}/>:null}</Pressable>;
}

const s=StyleSheet.create({
 page:{flex:1,backgroundColor:'#FAF9FC'},loading:{flex:1,backgroundColor:'#FAF9FC',alignItems:'center',justifyContent:'center',gap:14},muted:{color:muted,fontSize:13},
 publicHeader:{height:82,paddingHorizontal:30,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:'#EEEAF3',backgroundColor:'#FFFFFF'},
 brand:{flexDirection:'row',alignItems:'center',gap:11},logoMark:{width:38,height:38,borderRadius:13,backgroundColor:ink,alignItems:'center',justifyContent:'center'},logoGlyph:{color:'#D9C9FF',fontSize:24,fontWeight:'900'},brandName:{fontSize:14,fontWeight:'900',letterSpacing:1.6,color:ink},brandSub:{fontSize:8,fontWeight:'800',letterSpacing:1.7,color:'#948BA2',marginTop:3},
 headerActions:{flexDirection:'row',alignItems:'center',gap:12},headerNote:{fontSize:11,color:'#8A8396',marginRight:12},outlineButton:{borderWidth:1,borderColor:'#E4DFEB',paddingHorizontal:17,paddingVertical:11,borderRadius:12},outlineText:{fontSize:11,fontWeight:'800',color:ink},primaryButton:{backgroundColor:ink,paddingHorizontal:19,paddingVertical:13,borderRadius:12,alignItems:'center',justifyContent:'center'},primaryText:{color:'#FFFFFF',fontSize:11,fontWeight:'900',letterSpacing:.2},fullButton:{width:'100%',marginTop:14},disabled:{opacity:.55},
 landing:{paddingBottom:34},hero:{maxWidth:1240,width:'100%',alignSelf:'center',paddingHorizontal:30,paddingTop:74,paddingBottom:80,alignItems:'center',gap:34},heroCopy:{flex:1,minWidth:0},eyebrow:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:20},dot:{width:7,height:7,borderRadius:9,backgroundColor:'#8F6EE1'},eyebrowText:{fontSize:9,fontWeight:'900',letterSpacing:1.6,color:'#8A7D9D'},heroTitle:{fontWeight:'900',letterSpacing:-2.4,lineHeight:1.08,color:ink},heroAccent:{color:'#8B6AD5'},heroDescription:{fontSize:15,lineHeight:26,color:'#777084',maxWidth:470,marginTop:22},heroActions:{marginTop:28,gap:12,alignItems:'flex-start'},heroMeta:{fontSize:10,color:'#928B9C'},trustRow:{flexDirection:'row',flexWrap:'wrap',gap:20,marginTop:35},trustItem:{fontSize:10,color:'#827B8E',fontWeight:'700'},
 previewWrap:{flex:1,width:'100%',maxWidth:510,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:14},previewGlow:{position:'absolute',width:'90%',height:'90%',backgroundColor:'#E8DFFF',borderRadius:220,opacity:.65},previewCard:{width:'94%',backgroundColor:'#FFFFFF',borderRadius:22,borderWidth:1,borderColor:'#EAE5F0',overflow:'hidden',shadowColor:'#4B3B68',shadowOpacity:.13,shadowRadius:30,shadowOffset:{width:0,height:18},elevation:7},previewTop:{height:54,paddingHorizontal:18,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:'#F0EDF4',gap:13},previewDots:{flexDirection:'row',gap:5},previewLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.5,color:'#A39BAC',flex:1},previewAvatar:{width:26,height:26,borderRadius:20,backgroundColor:'#E9E0FA',textAlign:'center',textAlignVertical:'center',fontSize:10,fontWeight:'900',color:'#7654B6'},previewBody:{padding:22},previewOverline:{fontSize:8,fontWeight:'900',letterSpacing:1.6,color:'#9477D1'},previewHeading:{fontSize:22,fontWeight:'900',color:ink,marginTop:8},previewSub:{fontSize:10,color:'#918A9B',marginTop:5},previewStats:{flexDirection:'row',gap:10,marginTop:22,marginBottom:16},stat:{flex:1,backgroundColor:'#F8F6FB',borderRadius:12,padding:12},statNumber:{fontSize:21,fontWeight:'900',color:ink},statLabel:{fontSize:7,fontWeight:'900',letterSpacing:1,color:'#938B9E',marginTop:4},previewPrompt:{flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:'#F0EDF4',borderRadius:12,padding:11,marginTop:9},promptIcon:{width:34,height:34,borderRadius:10,backgroundColor:'#EEE7FC',alignItems:'center',justifyContent:'center'},promptIconText:{fontSize:15,color:'#8262C6'},promptTitle:{fontSize:10,fontWeight:'800',color:'#292334'},promptSub:{fontSize:7,color:'#9A93A4',letterSpacing:.8,marginTop:4},promptStar:{fontSize:18,color:'#B2AABC'},previewFooter:{flexDirection:'row',justifyContent:'space-between',marginTop:17,paddingTop:13,borderTopWidth:1,borderColor:'#F0EDF4'},previewFooterText:{fontSize:7,fontWeight:'900',letterSpacing:1.2,color:'#A39BAC'},previewCheck:{fontSize:12,color:'#50A987',fontWeight:'900'},floatTag:{position:'absolute',right:0,bottom:0,backgroundColor:'#FFFFFF',borderRadius:14,padding:13,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:'#ECE6F3',shadowColor:'#44345E',shadowOpacity:.12,shadowRadius:16,elevation:4},floatTagIcon:{fontSize:21,color:'#8D6AD8'},floatTagTitle:{fontSize:10,fontWeight:'900',color:ink},floatTagSub:{fontSize:8,color:'#938A9E',marginTop:3},
 featureSection:{backgroundColor:'#F2EFF8',paddingHorizontal:30,paddingVertical:62,alignItems:'center'},sectionKicker:{fontSize:8,fontWeight:'900',letterSpacing:2,color:'#8C75B8'},sectionTitle:{fontSize:29,fontWeight:'900',letterSpacing:-.8,color:ink,marginTop:11,marginBottom:28,textAlign:'center'},features:{maxWidth:1180,width:'100%',gap:15},featureCard:{flex:1,minHeight:170,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E9E4F0',borderRadius:17,padding:22},featureIcon:{width:38,height:38,borderRadius:12,backgroundColor:'#F0EAFB',alignItems:'center',justifyContent:'center'},featureIconText:{fontSize:18,color:'#805DC6'},featureTitle:{fontSize:14,fontWeight:'900',color:ink,marginTop:17},featureBody:{fontSize:11,lineHeight:19,color:'#827B8F',marginTop:8},bottomCta:{marginHorizontal:24,marginTop:42,padding:35,borderRadius:22,backgroundColor:ink,alignItems:'center'},bottomTitle:{fontSize:26,fontWeight:'900',color:'#FFFFFF'},bottomCopy:{fontSize:11,color:'#BEB5CD',marginTop:9,marginBottom:20,textAlign:'center'},footer:{textAlign:'center',fontSize:8,letterSpacing:1.5,color:'#A59DAD',marginTop:28},
 authPage:{flexGrow:1,minHeight:620,padding:30,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'center',gap:55,backgroundColor:'#F5F2FA'},authVisual:{flex:1,minWidth:270,maxWidth:480},authTitle:{fontSize:43,fontWeight:'900',letterSpacing:-1.7,lineHeight:49,color:ink},authCopy:{fontSize:13,lineHeight:23,color:'#777084',marginTop:18},authPoints:{gap:13,marginTop:28},point:{fontSize:11,color:'#5D566A',fontWeight:'700'},authCard:{width:'100%',maxWidth:420,padding:29,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E9E4F0',borderRadius:20,shadowColor:'#40334F',shadowOpacity:.07,shadowRadius:25,elevation:4},cardKicker:{fontSize:8,fontWeight:'900',letterSpacing:1.7,color:'#9071D2'},cardTitle:{fontSize:23,fontWeight:'900',color:ink,marginTop:10},cardCopy:{fontSize:11,lineHeight:18,color:'#898194',marginTop:8},fieldLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.2,color:'#716A7D',marginTop:24,marginBottom:8},emailInput:{height:48,borderWidth:1,borderColor:'#E4DFEB',borderRadius:11,paddingHorizontal:13,color:ink,fontSize:12},notice:{fontSize:10,lineHeight:17,color:'#6D5A93',marginTop:14},backLink:{fontSize:10,color:'#7758B9',fontWeight:'800',marginTop:22},privacy:{fontSize:9,color:'#A29AAA',textAlign:'center',marginTop:24},
 appShell:{flex:1,flexDirection:'row',backgroundColor:'#F6F4F9'},sidebar:{backgroundColor:'#FFFFFF',borderRightWidth:1,borderColor:'#EAE6EF',paddingHorizontal:13,paddingTop:20,paddingBottom:15},sideBrand:{paddingHorizontal:5,marginBottom:37},sideLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.6,color:'#A49BAF',marginLeft:10,marginBottom:12},navItem:{height:46,paddingHorizontal:12,borderRadius:12,flexDirection:'row',alignItems:'center',gap:12,marginBottom:6,position:'relative'},navActive:{backgroundColor:'#F0EBF9'},navCompact:{justifyContent:'center',paddingHorizontal:0},navIcon:{fontSize:17,color:'#8C8497',width:20,textAlign:'center'},navIconActive:{color:'#7856BE'},navLabel:{fontSize:10,fontWeight:'700',color:'#756E80'},navLabelActive:{color:'#60439E',fontWeight:'900'},navIndicator:{position:'absolute',left:0,top:11,bottom:11,width:3,borderRadius:3,backgroundColor:'#8E6AD6'},sideTip:{backgroundColor:'#F5F1FB',borderRadius:14,padding:14,marginBottom:17},sideTipIcon:{fontSize:19,color:'#8969CF'},sideTipTitle:{fontSize:11,fontWeight:'900',color:ink,marginTop:7},sideTipCopy:{fontSize:9,lineHeight:15,color:'#877F92',marginTop:5},sideUser:{borderTopWidth:1,borderColor:'#EEEAF2',paddingTop:15,flexDirection:'row',alignItems:'center',gap:9},userAvatar:{width:32,height:32,borderRadius:20,backgroundColor:'#E9E1F7',alignItems:'center',justifyContent:'center'},userAvatarText:{fontSize:11,fontWeight:'900',color:'#7657B7'},userEmail:{fontSize:9,fontWeight:'800',color:'#40394B'},userPlan:{fontSize:7,color:'#9C94A6',letterSpacing:1,marginTop:3},signOutIcon:{fontSize:17,color:'#8B8297',padding:5},appMain:{flex:1,minWidth:0},appTopbar:{height:76,paddingHorizontal:27,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderColor:'#EAE6EF',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},appTopTitle:{fontSize:16,fontWeight:'900',color:ink},appTopSub:{fontSize:9,color:'#938B9E',marginTop:4},topbarRight:{flexDirection:'row',alignItems:'center',gap:17},syncPill:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'#EFF8F3',paddingHorizontal:10,paddingVertical:7,borderRadius:20},syncText:{fontSize:7,fontWeight:'900',letterSpacing:1,color:'#4B9474'},appContent:{flex:1,minHeight:0},mobileTop:{height:58,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderColor:'#EAE6EF',paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},menuButton:{padding:8},menuGlyph:{fontSize:20,color:ink},mobileMenu:{backgroundColor:'#FFFFFF',padding:12,borderBottomWidth:1,borderColor:'#EAE6EF'},signOut:{padding:12},signOutText:{fontSize:10,fontWeight:'800',color:'#8A5260'},bottomNav:{height:65,backgroundColor:'#FFFFFF',borderTopWidth:1,borderColor:'#EAE6EF',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:5}
});
