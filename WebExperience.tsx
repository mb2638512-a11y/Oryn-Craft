import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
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
import { useTheme } from './src/theme/ThemeContext';
import ThemeToggle from './src/theme/ThemeToggle';

type Section = 'workspace' | 'discover' | 'profile';
const purple = '#A98AF5';
const ink = '#171322';
const muted = '#A6AEC4';
const brandLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="n" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#080B16"/><stop offset="1" stop-color="#17152F"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F1E8FF"/><stop offset=".45" stop-color="#B9A5FF"/><stop offset="1" stop-color="#62D2E8"/></linearGradient></defs><rect x="12" y="12" width="488" height="488" rx="132" fill="url(#n)"/><rect x="13" y="13" width="486" height="486" rx="131" fill="none" stroke="#8172C9" stroke-opacity=".7" stroke-width="3"/><path d="M256 112c-80 0-144 64-144 144s64 144 144 144M256 112c80 0 144 64 144 144 0 38-15 73-39 99" fill="none" stroke="url(#g)" stroke-width="31" stroke-linecap="round"/><path d="m215 211 73 45-73 45m73-45h65" fill="none" stroke="url(#g)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><path d="m359 101 8 24 24 8-24 8-8 24-8-24-24-8 24-8z" fill="#F4EFFF"/></svg>`;

export default function WebExperience() {
  const { width } = useWindowDimensions();
  const { dark } = useTheme();
  const s = dark ? darkStyles : lightStyles;
  const mobile = width < 760;
  const compact = width >= 760 && width < 1120;
  const [session, setSession] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [authPage, setAuthPage] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin'|'signup'>('signin');
  const [verificationPending, setVerificationPending] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [section, setSection] = useState<Section>('workspace');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const refreshSession = async () => {
      try { const current = await getCurrentSession(); if (active) setSession(current); }
      catch (error) { if (active) setNotice(error instanceof Error ? error.message : 'Could not prepare your account.'); }
      finally { if (active) setChecking(false); }
    };
    void refreshSession();
    const unsubscribe = subscribeToFirebaseAuth(user => {
      if (!user) { setSession(null); setChecking(false); return; }
      void refreshSession();
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  async function submitEmailAuth() {
    if (!email.trim() || !password) { setNotice('Enter your email and password.'); return; }
    if (authMode === 'signup' && password.length < 8) { setNotice('Use a password with at least 8 characters.'); return; }
    if (authMode === 'signup' && password !== confirmPassword) { setNotice('Your passwords do not match.'); return; }
    setAuthBusy(true); setNotice('');
    try {
      if (authMode === 'signup') {
        await signUpWithFirebasePassword(email.trim(), password);
        setVerificationPending(true);
        setNotice('Check your inbox for a verification link. Open it, then return here to finish setting up your account.');
      } else await signInWithFirebasePassword(email.trim(), password);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Authentication failed. Please try again.'); }
    finally { setAuthBusy(false); }
  }

  async function confirmEmailVerification() {
    setAuthBusy(true); setNotice('');
    try {
      const verified = await refreshFirebaseEmailVerification();
      if (!verified) { setNotice('Email is not verified yet. Open the link in your inbox, then try again.'); return; }
      setSession(await getCurrentSession());
      setVerificationPending(false);
      setNotice('Email verified. Your ORYN Craft cloud account is ready.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Account setup is incomplete.'); }
    finally { setAuthBusy(false); }
  }

  async function resendVerificationEmail() {
    setAuthBusy(true); setNotice('');
    try {
      const sent = await resendFirebaseVerificationEmail();
      setNotice(sent ? 'Verification email sent. Check your inbox and spam folder.' : 'Your email is already verified. Tap “I have verified my email”.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not resend verification email.'); }
    finally { setAuthBusy(false); }
  }

  async function resetEmailPassword() {
    if (!email.trim()) { setNotice('Enter your email address first.'); return; }
    setAuthBusy(true); setNotice('');
    try { await sendFirebasePasswordReset(email.trim()); setNotice('Firebase has sent a password reset email. Follow its link to choose a new password.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not send the password reset email.'); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    await signOutFromBothAuthProviders();
    setSection('workspace');
  }

  if (checking) return <View style={s.loading}><ActivityIndicator color={purple} size="large"/><Text style={s.muted}>Preparing your cloud workspace…</Text></View>;


  if (!session) {
    return <View style={s.page}>
      <View style={s.publicHeader}>
        <Pressable style={s.brand} onPress={() => setAuthPage(false)}><View style={s.logoMark}><SvgXml xml={brandLogo} width={38} height={38}/></View><View><Text style={s.brandName}>ORYN CRAFT</Text><Text style={s.brandSub}>YOUR CREATIVE CLOUD</Text></View></Pressable>
        <View style={s.headerActions}>
          {!mobile ? <Text style={s.headerNote}>One creative home. Every device.</Text> : null}
          {!mobile ? <Pressable style={s.outlineButton} onPress={() => setAuthPage(true)}><Text style={s.outlineText}>Sign in</Text></Pressable> : null}
          <ThemeToggle compact/><Pressable style={s.primaryButton} onPress={() => setAuthPage(true)}><Text style={s.primaryText}>Get started</Text></Pressable>
        </View>
      </View>
      {authPage ? <ScrollView contentContainerStyle={[s.authPage, mobile && {padding:20,gap:28,flexDirection:"column",alignItems:"stretch"}]}>
        <View style={s.authVisual}>
          <View style={s.eyebrow}><View style={s.dot}/><Text style={s.eyebrowText}>A PRIVATE SPACE FOR YOUR CREATIVE WORK</Text></View>
          <Text style={s.authTitle}>Your ideas, organised.{"\n"}Your work, always close.</Text>
          <Text style={s.authCopy}>Keep prompts, images, videos and collections together. Start with a private draft, then publish only what you want to share.</Text>
          <View style={s.authPoints}><Text style={s.point}>✦  Private cloud drafts</Text><Text style={s.point}>✦  One account across devices</Text><Text style={s.point}>✦  Publish when you are ready</Text></View>
        </View>
        <View style={[s.authCard,mobile&&{padding:22}]}>
          <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={s.cardKicker}>WELCOME TO ORYN</Text><ThemeToggle compact/></View>
          <Text style={s.cardTitle}>{authMode === 'signup' ? 'Create your account' : 'Sign in to your space'}</Text>
          <Text style={s.cardCopy}>Sign in once to reach your creative library on web and Android. Your private drafts stay yours until you choose to publish.</Text>
          <GoogleSignInButton variant={dark?"dark":"light"} onError={error => setNotice(error.message)} style={s.fullButton}/>
          <Text style={[s.fieldLabel,{textAlign:'center'}]}>OR USE EMAIL & PASSWORD</Text>
          <View style={{flexDirection:'row',gap:8,marginBottom:10}}>
            <Pressable onPress={()=>{setAuthMode('signin');setNotice('')}} style={[s.authModeButton,authMode==='signin'&&s.authModeButtonActive]}><Text style={[s.authModeText,authMode==='signin'&&s.authModeTextActive]}>Sign In</Text></Pressable>
            <Pressable onPress={()=>{setAuthMode('signup');setNotice('')}} style={[s.authModeButton,authMode==='signup'&&s.authModeButtonActive]}><Text style={[s.authModeText,authMode==='signup'&&s.authModeTextActive]}>Create account</Text></Pressable>
          </View>
          <Text style={s.fieldLabel}>EMAIL ADDRESS</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor="#8F879C" style={s.emailInput}/>
          <Text style={s.fieldLabel}>PASSWORD</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={authMode==='signup'?"new-password":"current-password"} placeholder={authMode==='signup'?"At least 8 characters":"Enter your password"} placeholderTextColor="#8F879C" style={s.emailInput}/>
          {authMode==='signup'?<><Text style={s.fieldLabel}>CONFIRM PASSWORD</Text><TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" placeholder="Enter your password again" placeholderTextColor="#8F879C" style={s.emailInput}/></>:null}
          <Pressable disabled={authBusy} onPress={submitEmailAuth} style={[s.primaryButton,s.fullButton,authBusy&&s.disabled]}><Text style={s.primaryText}>{authBusy?'Please wait…':authMode==='signup'?'Create account  →':'Sign in  →'}</Text></Pressable>
          {authMode==='signin'?<Pressable disabled={authBusy} onPress={resetEmailPassword}><Text style={s.backLink}>Forgot password?</Text></Pressable>:null}{verificationPending?<><Pressable disabled={authBusy} onPress={resendVerificationEmail}><Text style={s.backLink}>Resend verification email</Text></Pressable><Pressable disabled={authBusy} onPress={confirmEmailVerification}><Text style={s.backLink}>I have verified my email</Text></Pressable></>:null}
          
          {notice ? <Text style={s.notice}>{notice}</Text> : null}
          <Pressable onPress={() => {setAuthPage(false);setNotice('')}}><Text style={s.backLink}>← Back to home</Text></Pressable>
          <Text style={s.privacy}>Your private drafts are not public unless you publish them.</Text>
        </View>
      </ScrollView> : <ScrollView contentContainerStyle={s.landing}>
        <View style={[s.hero,{flexDirection:mobile?'column':'row',paddingHorizontal:mobile?22:30,paddingTop:mobile?42:74,paddingBottom:mobile?48:80}]}>
          <View style={s.heroCopy}>
            <View style={s.eyebrow}><View style={s.dot}/><Text style={s.eyebrowText}>A CALMER HOME FOR YOUR CREATIVE PROCESS</Text></View>
            <Text style={[s.heroTitle,{fontSize:mobile?43:58}]}>Keep every good idea{"\n"}in one <Text style={s.heroAccent}>creative home.</Text></Text>
            <Text style={s.heroDescription}>Save prompts with images and video attachments, organise them into collections, and find them again when you need them. Your library follows you across web and Android.</Text>
            <View style={s.heroActions}><Pressable onPress={() => setAuthPage(true)} style={s.primaryButton}><Text style={s.primaryText}>Build your free library  →</Text></Pressable><Text style={s.heroMeta}>Private drafts · Publish when you choose</Text></View>
            <View style={s.trustRow}><Text style={s.trustItem}>◈  Cloud synced</Text><Text style={s.trustItem}>⌘  Creator-first</Text><Text style={s.trustItem}>◎  Made for focus</Text></View>
          </View>
          <View style={s.previewWrap}>
            <View style={s.previewGlow}/>
            <View style={s.previewCard}>
              <View style={s.previewTop}><View style={s.previewDots}><View/><View/><View/></View><Text style={s.previewLabel}>YOUR WORKSPACE</Text><Text style={s.previewAvatar}>M</Text></View>
              <View style={s.previewBody}>
                <Text style={s.previewOverline}>GOOD IDEAS LIVE HERE</Text><Text style={s.previewHeading}>Your creative library</Text><Text style={s.previewSub}>A clear place for the work you want to keep.</Text>
                <View style={s.previewStats}><View style={s.stat}><Text style={s.statNumber}>SAVE</Text><Text style={s.statLabel}>YOUR PROMPTS</Text></View><View style={s.stat}><Text style={s.statNumber}>SORT</Text><Text style={s.statLabel}>YOUR IDEAS</Text></View><View style={s.stat}><Text style={s.statNumber}>SHARE</Text><Text style={s.statLabel}>ON YOUR TERMS</Text></View></View>
                <View style={s.previewPrompt}><View style={s.promptIcon}><Text style={s.promptIconText}>✦</Text></View><View style={{flex:1}}><Text style={s.promptTitle}>Editorial portrait prompt</Text><Text style={s.promptSub}>IMAGE PROMPT · PRIVATE DRAFT</Text></View><Text style={s.promptStar}>☆</Text></View>
                <View style={s.previewPrompt}><View style={[s.promptIcon,{backgroundColor:'#DDF3E9'}]}><Text style={[s.promptIconText,{color:'#398D70'}]}>⌘</Text></View><View style={{flex:1}}><Text style={s.promptTitle}>Product launch prompt</Text><Text style={s.promptSub}>BUSINESS · PRIVATE DRAFT</Text></View><Text style={s.promptStar}>☆</Text></View>
                <View style={s.previewFooter}><Text style={s.previewFooterText}>SYNCED WITH YOUR CLOUD</Text><Text style={s.previewCheck}>✓</Text></View>
              </View>
            </View>
            <View style={s.floatTag}><Text style={s.floatTagIcon}>✧</Text><View><Text style={s.floatTagTitle}>Your ideas, in sync</Text><Text style={s.floatTagSub}>Web + Android</Text></View></View>
          </View>
        </View>
        <View style={s.featureSection}>
          <Text style={s.sectionKicker}>THE TOOLS YOUR IDEAS NEED</Text><Text style={s.sectionTitle}>From first draft to shared inspiration.</Text>
          <View style={[s.features,{flexDirection:mobile?'column':'row'}]}>
            <Feature styles={s} icon="✦" title="A library you can shape" body="Organise prompts with categories, tags, collections and favourites. Keep useful revisions together."/>
            <Feature styles={s} icon="↗" title="Keep media with the prompt" body="Add image and video references to a prompt, then return to it from web or Android."/>
            <Feature styles={s} icon="◎" title="Share when you are ready" body="Turn a private draft into a community post when you decide it is ready."/>
          </View>
        </View>
        <View style={s.bottomCta}><Text style={s.bottomTitle}>Give your next idea a place to grow.</Text><Text style={s.bottomCopy}>Save your first prompt, add a reference, and build a library around the way you create.</Text><Pressable onPress={() => setAuthPage(true)} style={s.primaryButton}><Text style={s.primaryText}>Create your free library  →</Text></Pressable></View>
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
    {mobile ? <View style={s.mobileTop}><Pressable style={s.brand} onPress={()=>setSection('workspace')}><View style={s.logoMark}><SvgXml xml={brandLogo} width={38} height={38}/></View><Text style={s.brandName}>ORYN CRAFT</Text></Pressable><View style={{flexDirection:"row",alignItems:"center",gap:8}}><ThemeToggle compact/><Pressable onPress={()=>setMenuOpen(v=>!v)} style={s.menuButton}><Text style={s.menuGlyph}>{menuOpen?'×':'☰'}</Text></Pressable></View></View> : null}
    {mobile && menuOpen ? <View style={s.mobileMenu}>{items.map(item=><NavButton styles={s} key={item.id} item={item} active={section===item.id} onPress={()=>{setSection(item.id);setMenuOpen(false)}} compact={false}/>)}<Pressable onPress={signOut} style={s.signOut}><Text style={s.signOutText}>↪  Sign out</Text></Pressable></View> : null}
    {!mobile ? <View style={[s.sidebar,{width:compact?82:248}]}>
      <Pressable style={[s.brand,s.sideBrand]} onPress={()=>setSection('workspace')}><View style={s.logoMark}><SvgXml xml={brandLogo} width={38} height={38}/></View>{!compact?<View><Text style={s.brandName}>ORYN CRAFT</Text><Text style={s.brandSub}>CREATOR CLOUD</Text></View>:null}</Pressable>
      {!compact?<Text style={s.sideLabel}>YOUR SPACE</Text>:null}
      {items.map(item=><NavButton styles={s} key={item.id} item={item} active={section===item.id} onPress={()=>setSection(item.id)} compact={compact}/>)}
      <View style={{flex:1}}/>
      {!compact?<View style={s.sideTip}><Text style={s.sideTipIcon}>✧</Text><Text style={s.sideTipTitle}>Keep creating.</Text><Text style={s.sideTipCopy}>Your ideas are saved to your cloud library.</Text></View>:null}
      <View style={s.sideUser}><View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email||'M').slice(0,1).toUpperCase()}</Text></View>{!compact?<View style={{flex:1}}><Text numberOfLines={1} style={s.userEmail}>{session.user.email}</Text><Text style={s.userPlan}>FREE ACCOUNT</Text></View>:null}<Pressable onPress={signOut}><Text style={s.signOutIcon}>↪</Text></Pressable></View>
    </View>:null}
    <View style={s.appMain}>
      {!mobile?<View style={s.appTopbar}><View><Text style={s.appTopTitle}>{items.find(i=>i.id===section)?.label}</Text><Text style={s.appTopSub}>Your prompts and creator community, together.</Text></View><View style={s.topbarRight}><ThemeToggle compact/><View style={s.syncPill}><View style={s.dot}/><Text style={s.syncText}>CLOUD CONNECTED</Text></View><View style={s.userAvatar}><Text style={s.userAvatarText}>{(session.user.email||'M').slice(0,1).toUpperCase()}</Text></View></View></View>:null}
      <View style={s.appContent}>{section==='workspace'?<CloudOnlyApp/>:<AccountHub dark={dark} localPrompts={[]} openProfile={section==='profile'}/>}</View>
      {mobile?<View style={s.bottomNav}>{items.map(item=><NavButton styles={s} key={item.id} item={item} active={section===item.id} onPress={()=>setSection(item.id)} compact={false}/>)}</View>:null}
    </View>
  </View>;
}

function Feature({icon,title,body,styles}:{icon:string;title:string;body:string;styles:any}) {
  return <View style={styles.featureCard}><View style={styles.featureIcon}><Text style={styles.featureIconText}>{icon}</Text></View><Text style={styles.featureTitle}>{title}</Text><Text style={styles.featureBody}>{body}</Text></View>;
}
function NavButton({item,active,onPress,compact,styles}:{item:{id:string;label:string;icon:string};active:boolean;onPress:()=>void;compact:boolean;styles:any}) {
  return <Pressable onPress={onPress} style={[styles.navItem,active&&styles.navActive,compact&&styles.navCompact]}><Text style={[styles.navIcon,active&&styles.navIconActive]}>{item.icon}</Text>{!compact?<Text style={[styles.navLabel,active&&styles.navLabelActive]}>{item.label}</Text>:null}{active&&!compact?<View style={styles.navIndicator}/>:null}</Pressable>;
}

const darkStyles=StyleSheet.create({
 page:{flex:1,backgroundColor:'#080B14'},loading:{flex:1,backgroundColor:'#080B14',alignItems:'center',justifyContent:'center',gap:14},muted:{color:muted,fontSize:13},
 publicHeader:{height:82,paddingHorizontal:30,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:'#22283A',backgroundColor:'#0B0F1B'},
 brand:{flexDirection:'row',alignItems:'center',gap:11},logoMark:{width:38,height:38,borderRadius:13,backgroundColor:'#11182A',alignItems:'center',justifyContent:'center',overflow:'hidden'},logoGlyph:{color:'#D9C9FF',fontSize:24,fontWeight:'900'},brandName:{fontSize:14,fontWeight:'900',letterSpacing:1.6,color:'#F4F2FA'},brandSub:{fontSize:8,fontWeight:'800',letterSpacing:1.7,color:'#8D96AF',marginTop:3},
 headerActions:{flexDirection:'row',alignItems:'center',gap:12},headerNote:{fontSize:11,color:'#8A8396',marginRight:12},outlineButton:{borderWidth:1,borderColor:'#343B52',paddingHorizontal:17,paddingVertical:11,borderRadius:12,backgroundColor:'#111726'},outlineText:{fontSize:11,fontWeight:'800',color:'#E8E5F2'},primaryButton:{backgroundColor:'#8067F4',paddingHorizontal:19,paddingVertical:13,borderRadius:12,alignItems:'center',justifyContent:'center',shadowColor:'#8067F4',shadowOpacity:.24,shadowRadius:14,elevation:4},primaryText:{color:'#FFFFFF',fontSize:11,fontWeight:'900',letterSpacing:.2},fullButton:{width:'100%',marginTop:14},disabled:{opacity:.55},
 landing:{paddingBottom:34},hero:{maxWidth:1240,width:'100%',alignSelf:'center',paddingHorizontal:30,paddingTop:74,paddingBottom:80,alignItems:'center',gap:34},heroCopy:{flex:1,minWidth:0},eyebrow:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:20},dot:{width:7,height:7,borderRadius:9,backgroundColor:'#8F6EE1'},eyebrowText:{fontSize:9,fontWeight:'900',letterSpacing:1.6,color:'#8A7D9D'},heroTitle:{fontWeight:'900',letterSpacing:-2.4,lineHeight:1.08,color:'#F7F5FC'},heroAccent:{color:'#B7A5FF'},heroDescription:{fontSize:15,lineHeight:26,color:'#A6AEC4',maxWidth:470,marginTop:22},heroActions:{marginTop:28,gap:12,alignItems:'flex-start'},heroMeta:{fontSize:10,color:'#939CB4'},trustRow:{flexDirection:'row',flexWrap:'wrap',gap:20,marginTop:35},trustItem:{fontSize:10,color:'#A5AEC4',fontWeight:'700'},
 previewWrap:{flex:1,width:'100%',maxWidth:510,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:14},previewGlow:{position:'absolute',width:'90%',height:'90%',backgroundColor:'#6550C9',borderRadius:220,opacity:.22},previewCard:{width:'94%',backgroundColor:'#151B2B',borderRadius:22,borderWidth:1,borderColor:'#303954',overflow:'hidden',shadowColor:'#4B3B68',shadowOpacity:.13,shadowRadius:30,shadowOffset:{width:0,height:18},elevation:7},previewTop:{height:54,paddingHorizontal:18,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:'#303954',gap:13},previewDots:{flexDirection:'row',gap:5},previewLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.5,color:'#8994AE',flex:1},previewAvatar:{width:26,height:26,borderRadius:20,backgroundColor:'#E9E0FA',textAlign:'center',textAlignVertical:'center',fontSize:10,fontWeight:'900',color:'#7654B6'},previewBody:{padding:22},previewOverline:{fontSize:8,fontWeight:'900',letterSpacing:1.6,color:'#9477D1'},previewHeading:{fontSize:22,fontWeight:'900',color:'#F4F1FA',marginTop:8},previewSub:{fontSize:10,color:'#A4ADC3',marginTop:5},previewStats:{flexDirection:'row',gap:10,marginTop:22,marginBottom:16},stat:{flex:1,backgroundColor:'#0E1422',borderRadius:12,padding:12},statNumber:{fontSize:21,fontWeight:'900',color:'#F4F1FA'},statLabel:{fontSize:7,fontWeight:'900',letterSpacing:1,color:'#8994AE',marginTop:4},previewPrompt:{flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:'#303954',backgroundColor:'#101726',borderRadius:12,padding:11,marginTop:9},promptIcon:{width:34,height:34,borderRadius:10,backgroundColor:'#EEE7FC',alignItems:'center',justifyContent:'center'},promptIconText:{fontSize:15,color:'#8262C6'},promptTitle:{fontSize:10,fontWeight:'800',color:'#F1EDF8'},promptSub:{fontSize:7,color:'#9AA5BD',letterSpacing:.8,marginTop:4},promptStar:{fontSize:18,color:'#B2AABC'},previewFooter:{flexDirection:'row',justifyContent:'space-between',marginTop:17,paddingTop:13,borderTopWidth:1,borderColor:'#303954'},previewFooterText:{fontSize:7,fontWeight:'900',letterSpacing:1.2,color:'#8994AE'},previewCheck:{fontSize:12,color:'#50A987',fontWeight:'900'},floatTag:{position:'absolute',right:0,bottom:0,backgroundColor:'#FFFFFF',borderRadius:14,padding:13,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:'#ECE6F3',shadowColor:'#44345E',shadowOpacity:.12,shadowRadius:16,elevation:4},floatTagIcon:{fontSize:21,color:'#8D6AD8'},floatTagTitle:{fontSize:10,fontWeight:'900',color:ink},floatTagSub:{fontSize:8,color:'#938A9E',marginTop:3},
 featureSection:{backgroundColor:'#0D1220',paddingHorizontal:30,paddingVertical:62,alignItems:'center'},sectionKicker:{fontSize:8,fontWeight:'900',letterSpacing:2,color:'#A99AFF'},sectionTitle:{fontSize:29,fontWeight:'900',letterSpacing:-.8,color:'#F6F3FC',marginTop:11,marginBottom:28,textAlign:'center'},features:{maxWidth:1180,width:'100%',gap:15},featureCard:{flex:1,minHeight:170,backgroundColor:'#151C2D',borderWidth:1,borderColor:'#283149',borderRadius:17,padding:22},featureIcon:{width:38,height:38,borderRadius:12,backgroundColor:'#F0EAFB',alignItems:'center',justifyContent:'center'},featureIconText:{fontSize:18,color:'#805DC6'},featureTitle:{fontSize:14,fontWeight:'900',color:'#F3F0FA',marginTop:17},featureBody:{fontSize:11,lineHeight:19,color:'#A6AEC4',marginTop:8},bottomCta:{marginHorizontal:24,marginTop:42,padding:35,borderRadius:22,backgroundColor:'#17152D',alignItems:'center'},bottomTitle:{fontSize:26,fontWeight:'900',color:'#FFFFFF'},bottomCopy:{fontSize:11,color:'#C1BDD2',marginTop:9,marginBottom:20,textAlign:'center'},footer:{textAlign:'center',fontSize:8,letterSpacing:1.5,color:'#747F99',marginTop:28},
 authPage:{flexGrow:1,minHeight:620,padding:30,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'center',gap:55,backgroundColor:'#090D18'},authVisual:{flex:1,minWidth:270,maxWidth:480},authTitle:{fontSize:43,fontWeight:'900',letterSpacing:-1.7,lineHeight:49,color:'#F7F4FC'},authCopy:{fontSize:13,lineHeight:23,color:'#A6AEC4',marginTop:18},authPoints:{gap:13,marginTop:28},point:{fontSize:11,color:'#D0CBE0',fontWeight:'700'},authCard:{width:'100%',maxWidth:440,padding:30,backgroundColor:'#151B2B',borderWidth:1,borderColor:'#2B344C',borderRadius:24,shadowColor:'#000000',shadowOpacity:.28,shadowRadius:28,elevation:8},cardKicker:{fontSize:8,fontWeight:'900',letterSpacing:1.7,color:'#9071D2'},cardTitle:{fontSize:25,fontWeight:'900',color:'#F6F3FC',marginTop:10},cardCopy:{fontSize:11,lineHeight:18,color:'#A4ADC3',marginTop:8},authModeButton:{flex:1,justifyContent:'center',alignItems:'center',paddingVertical:12,borderRadius:11,borderWidth:1,borderColor:'#39435D',backgroundColor:'#0E1422'},authModeButtonActive:{backgroundColor:'#2B2450',borderColor:'#8975F6'},authModeText:{fontSize:10,fontWeight:'800',color:'#A6AEC4'},authModeTextActive:{color:'#DCD5FF'},fieldLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.2,color:'#B6B1C8',marginTop:24,marginBottom:8},emailInput:{height:50,borderWidth:1,borderColor:'#39435D',backgroundColor:'#0E1422',borderRadius:12,paddingHorizontal:14,color:'#F4F1FA',fontSize:13},notice:{fontSize:10,lineHeight:17,color:'#C4B7FF',backgroundColor:'#25203D',padding:11,borderRadius:10,marginTop:14},backLink:{fontSize:10,color:'#B7A5FF',fontWeight:'800',marginTop:22},privacy:{fontSize:9,color:'#8993AA',textAlign:'center',marginTop:24},
 appShell:{flex:1,flexDirection:'row',backgroundColor:'#F6F4F9'},sidebar:{backgroundColor:'#FFFFFF',borderRightWidth:1,borderColor:'#EAE6EF',paddingHorizontal:13,paddingTop:20,paddingBottom:15},sideBrand:{paddingHorizontal:5,marginBottom:37},sideLabel:{fontSize:8,fontWeight:'900',letterSpacing:1.6,color:'#A49BAF',marginLeft:10,marginBottom:12},navItem:{height:46,paddingHorizontal:12,borderRadius:12,flexDirection:'row',alignItems:'center',gap:12,marginBottom:6,position:'relative'},navActive:{backgroundColor:'#F0EBF9'},navCompact:{justifyContent:'center',paddingHorizontal:0},navIcon:{fontSize:17,color:'#8C8497',width:20,textAlign:'center'},navIconActive:{color:'#7856BE'},navLabel:{fontSize:10,fontWeight:'700',color:'#756E80'},navLabelActive:{color:'#60439E',fontWeight:'900'},navIndicator:{position:'absolute',left:0,top:11,bottom:11,width:3,borderRadius:3,backgroundColor:'#8E6AD6'},sideTip:{backgroundColor:'#F5F1FB',borderRadius:14,padding:14,marginBottom:17},sideTipIcon:{fontSize:19,color:'#8969CF'},sideTipTitle:{fontSize:11,fontWeight:'900',color:ink,marginTop:7},sideTipCopy:{fontSize:9,lineHeight:15,color:'#877F92',marginTop:5},sideUser:{borderTopWidth:1,borderColor:'#EEEAF2',paddingTop:15,flexDirection:'row',alignItems:'center',gap:9},userAvatar:{width:32,height:32,borderRadius:20,backgroundColor:'#E9E1F7',alignItems:'center',justifyContent:'center'},userAvatarText:{fontSize:11,fontWeight:'900',color:'#7657B7'},userEmail:{fontSize:9,fontWeight:'800',color:'#40394B'},userPlan:{fontSize:7,color:'#9C94A6',letterSpacing:1,marginTop:3},signOutIcon:{fontSize:17,color:'#8B8297',padding:5},appMain:{flex:1,minWidth:0},appTopbar:{height:76,paddingHorizontal:27,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderColor:'#EAE6EF',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},appTopTitle:{fontSize:16,fontWeight:'900',color:ink},appTopSub:{fontSize:9,color:'#938B9E',marginTop:4},topbarRight:{flexDirection:'row',alignItems:'center',gap:17},syncPill:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'#EFF8F3',paddingHorizontal:10,paddingVertical:7,borderRadius:20},syncText:{fontSize:7,fontWeight:'900',letterSpacing:1,color:'#4B9474'},appContent:{flex:1,minHeight:0},mobileTop:{height:58,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderColor:'#EAE6EF',paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},menuButton:{padding:8},menuGlyph:{fontSize:20,color:ink},mobileMenu:{backgroundColor:'#FFFFFF',padding:12,borderBottomWidth:1,borderColor:'#EAE6EF'},signOut:{padding:12},signOutText:{fontSize:10,fontWeight:'800',color:'#8A5260'},bottomNav:{height:65,backgroundColor:'#FFFFFF',borderTopWidth:1,borderColor:'#EAE6EF',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:5}
});


const lightStyles = {
 ...darkStyles,
 page:{...StyleSheet.flatten(darkStyles.page),backgroundColor:'#F8F7FC'},
 loading:{...StyleSheet.flatten(darkStyles.loading),backgroundColor:'#F8F7FC'},
 muted:{...StyleSheet.flatten(darkStyles.muted),color:'#777184'},
 publicHeader:{...StyleSheet.flatten(darkStyles.publicHeader),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'},
 brandName:{...StyleSheet.flatten(darkStyles.brandName),color:'#211A2B'},
 brandSub:{...StyleSheet.flatten(darkStyles.brandSub),color:'#8B8298'},
 headerNote:{...StyleSheet.flatten(darkStyles.headerNote),color:'#81788E'},
 outlineButton:{...StyleSheet.flatten(darkStyles.outlineButton),backgroundColor:'#FFFFFF',borderColor:'#E2DCEB'},
 outlineText:{...StyleSheet.flatten(darkStyles.outlineText),color:'#342B43'},
 heroTitle:{...StyleSheet.flatten(darkStyles.heroTitle),color:'#211A2B'},
 heroDescription:{...StyleSheet.flatten(darkStyles.heroDescription),color:'#6F687C'},
 heroMeta:{...StyleSheet.flatten(darkStyles.heroMeta),color:'#81788E'},
 trustItem:{...StyleSheet.flatten(darkStyles.trustItem),color:'#6F687C'},
 previewCard:{...StyleSheet.flatten(darkStyles.previewCard),backgroundColor:'#FFFFFF',borderColor:'#E8E2F0'},
 previewLabel:{...StyleSheet.flatten(darkStyles.previewLabel),color:'#81788E'},
 previewHeading:{...StyleSheet.flatten(darkStyles.previewHeading),color:'#211A2B'},
 previewSub:{...StyleSheet.flatten(darkStyles.previewSub),color:'#777184'},
 stat:{...StyleSheet.flatten(darkStyles.stat),backgroundColor:'#F5F2FA'},
 statNumber:{...StyleSheet.flatten(darkStyles.statNumber),color:'#211A2B'},
 statLabel:{...StyleSheet.flatten(darkStyles.statLabel),color:'#81788E'},
 previewPrompt:{...StyleSheet.flatten(darkStyles.previewPrompt),backgroundColor:'#FBFAFD',borderColor:'#EAE4F0'},
 promptTitle:{...StyleSheet.flatten(darkStyles.promptTitle),color:'#342B43'},
 promptSub:{...StyleSheet.flatten(darkStyles.promptSub),color:'#81788E'},
 previewFooter:{...StyleSheet.flatten(darkStyles.previewFooter),borderColor:'#EEE9F4'},
 previewFooterText:{...StyleSheet.flatten(darkStyles.previewFooterText),color:'#81788E'},
 featureSection:{...StyleSheet.flatten(darkStyles.featureSection),backgroundColor:'#F1EEF7'},
 sectionTitle:{...StyleSheet.flatten(darkStyles.sectionTitle),color:'#211A2B'},
 featureCard:{...StyleSheet.flatten(darkStyles.featureCard),backgroundColor:'#FFFFFF',borderColor:'#E7E1EF'},
 featureTitle:{...StyleSheet.flatten(darkStyles.featureTitle),color:'#30273F'},
 featureBody:{...StyleSheet.flatten(darkStyles.featureBody),color:'#777184'},
 bottomCta:{...StyleSheet.flatten(darkStyles.bottomCta),backgroundColor:'#211A32'},
 footer:{...StyleSheet.flatten(darkStyles.footer),color:'#81788E'},
 authPage:{...StyleSheet.flatten(darkStyles.authPage),backgroundColor:'#F5F3F9'},
 authTitle:{...StyleSheet.flatten(darkStyles.authTitle),color:'#211A2B'},
 authCopy:{...StyleSheet.flatten(darkStyles.authCopy),color:'#6F687C'},
 point:{...StyleSheet.flatten(darkStyles.point),color:'#554C64'},
 authCard:{...StyleSheet.flatten(darkStyles.authCard),backgroundColor:'#FFFFFF',borderColor:'#E7E1EF',shadowOpacity:.08},
 cardTitle:{...StyleSheet.flatten(darkStyles.cardTitle),color:'#211A2B'},
 cardCopy:{...StyleSheet.flatten(darkStyles.cardCopy),color:'#777184'},
 authModeButton:{...StyleSheet.flatten(darkStyles.authModeButton),backgroundColor:'#F7F5FA',borderColor:'#E4DEED'},
 authModeButtonActive:{...StyleSheet.flatten(darkStyles.authModeButtonActive),backgroundColor:'#EEE8FB',borderColor:'#8B6BD0'},
 authModeText:{...StyleSheet.flatten(darkStyles.authModeText),color:'#766D83'},
 authModeTextActive:{...StyleSheet.flatten(darkStyles.authModeTextActive),color:'#64469E'},
 fieldLabel:{...StyleSheet.flatten(darkStyles.fieldLabel),color:'#71677F'},
 emailInput:{...StyleSheet.flatten(darkStyles.emailInput),backgroundColor:'#FBFAFD',borderColor:'#E3DDEA',color:'#211A2B'},
 notice:{...StyleSheet.flatten(darkStyles.notice),backgroundColor:'#F0EAFB',color:'#60439E'},
 backLink:{...StyleSheet.flatten(darkStyles.backLink),color:'#704DB2'},
 privacy:{...StyleSheet.flatten(darkStyles.privacy),color:'#81788E'},
 appShell:{...StyleSheet.flatten(darkStyles.appShell),backgroundColor:'#F7F6FA'},
 sidebar:{...StyleSheet.flatten(darkStyles.sidebar),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'},
 sideLabel:{...StyleSheet.flatten(darkStyles.sideLabel),color:'#958CA1'},
 navActive:{...StyleSheet.flatten(darkStyles.navActive),backgroundColor:'#F0EBF8'},
 navIcon:{...StyleSheet.flatten(darkStyles.navIcon),color:'#82798E'},
 navLabel:{...StyleSheet.flatten(darkStyles.navLabel),color:'#70677D'},
 sideTip:{...StyleSheet.flatten(darkStyles.sideTip),backgroundColor:'#F5F1FB'},
 sideTipTitle:{...StyleSheet.flatten(darkStyles.sideTipTitle),color:'#30273F'},
 sideTipCopy:{...StyleSheet.flatten(darkStyles.sideTipCopy),color:'#81788E'},
 sideUser:{...StyleSheet.flatten(darkStyles.sideUser),borderColor:'#EEE9F3'},
 userEmail:{...StyleSheet.flatten(darkStyles.userEmail),color:'#40394B'},
 appTopbar:{...StyleSheet.flatten(darkStyles.appTopbar),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'},
 appTopTitle:{...StyleSheet.flatten(darkStyles.appTopTitle),color:'#211A2B'},
 appTopSub:{...StyleSheet.flatten(darkStyles.appTopSub),color:'#81788E'},
 mobileTop:{...StyleSheet.flatten(darkStyles.mobileTop),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'},
 mobileMenu:{...StyleSheet.flatten(darkStyles.mobileMenu),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'},
 menuGlyph:{...StyleSheet.flatten(darkStyles.menuGlyph),color:'#211A2B'},
 bottomNav:{...StyleSheet.flatten(darkStyles.bottomNav),backgroundColor:'#FFFFFF',borderColor:'#E8E3EF'}
};
