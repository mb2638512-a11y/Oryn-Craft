import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as SQLite from 'expo-sqlite';
import { getSupabase } from './src/backend/client';
import { deleteCloudPrompt, listCloudPrompts, publishCloudPrompt, saveCloudPrompt, subscribeToCloudPrompts, type CloudPrompt } from './src/backend/library';
import { deleteCreatorMedia, deleteCreatorPost, uploadCreatorMedia } from './src/backend/social';
import AccountHub from './src/backend/AccountHub';
import CreativeStudio from './src/creative/CreativeStudio';
import { useTheme } from './src/theme/ThemeContext';
import ThemeToggle from './src/theme/ThemeToggle';
import { orynTheme, categoryColorFor } from './src/theme';
import { getCurrentSession } from './src/backend/auth';
import GoogleSignInButton from './src/backend/GoogleSignInButton';
import {
  sendFirebasePasswordReset,
  signInWithFirebasePassword,
  signOutFromBothAuthProviders,
  signUpWithFirebasePassword,
  subscribeToFirebaseAuth,
} from './src/backend/firebaseAuth';

type CloudAttachment = CloudPrompt['attachments'][number];
const categories = ['AI','Coding','Business','Images','Videos','Writing','Marketing','Study','Productivity','Other'];
const paletteFor = (dark:boolean) => dark ? { bg:orynTheme.bg, panel:orynTheme.surface, panel2:orynTheme.raised, line:orynTheme.line, text:orynTheme.text, muted:orynTheme.muted, purple:orynTheme.violet2, green:orynTheme.green, red:orynTheme.coral, cyan:orynTheme.cyan, yellow:orynTheme.yellow } : { bg:'#F7F6FB', panel:'#FFFFFF', panel2:'#F1EEF7', line:'#E4DEED', text:'#211A2B', muted:'#777184', purple:'#7654B8', green:'#21865F', red:'#C94D68', cyan:'#0891B2', yellow:'#C98A04' };

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function SparkBars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 26 }}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, minWidth: 4, borderRadius: 3, height: Math.max(3, (v / max) * 26), backgroundColor: color, opacity: v === 0 ? 0.22 : 0.5 + (values.length > 1 ? (i / (values.length - 1)) * 0.5 : 0) }} />
      ))}
    </View>
  );
}

export default function CloudOnlyApp({ embedded = false }: { embedded?: boolean } = {}) {
  const { dark: themeDark } = useTheme();
  // Embedded (web dashboard shell): follow the shared theme toggle so
  // dark/light mode works on web exactly like in the app. Android
  // keeps its own light/dark toggle behaviour unchanged.
  const dark = themeDark;
  const palette = useMemo(() => paletteFor(dark), [dark]);
  const st = useMemo(() => createStyles(palette), [palette]);
  const [session,setSession] = useState<any>(null);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [confirmPassword,setConfirmPassword] = useState('');
  const [authMode,setAuthMode] = useState<'signin'|'signup'>('signin');
  const [showPassword,setShowPassword] = useState(false);
  const [showConfirm,setShowConfirm] = useState(false);
  const [authBusy,setAuthBusy] = useState(false);
  const [prompts,setPrompts] = useState<CloudPrompt[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [publishing,setPublishing] = useState<string|null>(null);
  const [editing,setEditing] = useState<CloudPrompt|null>(null);
  const [editorOpen,setEditorOpen] = useState(false);
  const [title,setTitle] = useState('');
  const [body,setBody] = useState('');
  const [category,setCategory] = useState('AI');
  const [tags,setTags] = useState('');
  const [negative,setNegative] = useState('');
  const [collection,setCollection] = useState('');
  const [attachments,setAttachments] = useState<CloudAttachment[]>([]);
  const [filter,setFilter] = useState<'all'|'draft'|'published'|'favorites'>('all');
  const [tab,setTab] = useState<'library'|'community'|'studio'>('library');
  const [query,setQuery] = useState('');
  const [uploading,setUploading] = useState(false);
  const [importing,setImporting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setPrompts(await listCloudPrompts()); }
    catch (error) { Alert.alert('Cloud library unavailable', error instanceof Error ? error.message : 'Could not load your cloud library.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    const refreshSession = async () => {
      try { const current = await getCurrentSession(); if (active) setSession(current); }
      catch (error) { if (active) Alert.alert('Account setup incomplete', error instanceof Error ? error.message : String(error)); }
    };
    void refreshSession();
    const unsubscribe = subscribeToFirebaseAuth(user => {
      if (!user) { setSession(null); return; }
      void refreshSession();
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session) { setPrompts([]); setLoading(false); return; }
    void refresh();
    let unsubscribe:(()=>void)|undefined;
    void subscribeToCloudPrompts(() => { void refresh(); }).then(fn => { unsubscribe = fn; }).catch(error => Alert.alert('Realtime unavailable',String(error)));
    return () => { unsubscribe?.(); };
  }, [session?.user?.id,refresh]);

  const visible = useMemo(() => prompts.filter(item => {
    const matchesFilter = filter === 'all' || (filter === 'draft' && item.status === 'draft') || (filter === 'published' && item.status === 'published') || (filter === 'favorites' && item.is_favorite);
    const term = query.trim().toLowerCase();
    return matchesFilter && (!term || [item.title,item.prompt_body,item.category,...item.tags].join(' ').toLowerCase().includes(term));
  }),[prompts,filter,query]);

  const publishedCount = prompts.filter(p => p.status === 'published').length;
  const favoriteCount = prompts.filter(p => p.is_favorite).length;
  const usageTotal = prompts.reduce((sum, p) => sum + (p.usage_count || 0), 0);
  const collectionMapN = new Map<string, number>();
  prompts.forEach(p => { if (p.collection) collectionMapN.set(p.collection, (collectionMapN.get(p.collection) || 0) + 1); });
  const collectionBars = Array.from(collectionMapN.values()).sort((a, b) => b - a).slice(0, 7);
  while (collectionBars.length < 7) collectionBars.push(0);
  const dayKeyOf = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); };
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
  const last7Keys = last7.map(d => d.toISOString().slice(0, 10));
  const dayLabels = last7.map(d => d.toLocaleDateString(undefined, { weekday: 'narrow' }));
  const countByDay = (list: CloudPrompt[]) => last7Keys.map(k => list.filter(p => dayKeyOf(p.created_at) === k).length);
  const created7 = countByDay(prompts);
  const published7 = countByDay(prompts.filter(p => p.status === 'published'));
  const favorites7 = countByDay(prompts.filter(p => p.is_favorite));
  const created7Sum = created7.reduce((a, b) => a + b, 0);
  const max7 = Math.max(1, ...created7);
  const recentPrompts = [...prompts].sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)).slice(0, 5);

  function clearEditor() {
    setEditorOpen(false); setEditing(null); setTitle(''); setBody(''); setCategory('AI'); setTags(''); setNegative(''); setCollection(''); setAttachments([]);
  }
  function openEditor(item?:CloudPrompt) {
    setEditorOpen(true); setEditing(item || null);
    setTitle(item?.title || ''); setBody(item?.prompt_body || ''); setCategory(item?.category || 'AI');
    setTags((item?.tags || []).join(', ')); setNegative(item?.negative_prompt || '');
    setCollection(item?.collection || ''); setAttachments(item?.attachments || []);
  }
  async function signIn() {
    if (!email.trim() || !password) return Alert.alert('Missing details','Enter your email and password.');
    if (authMode==='signup' && password.length<8) return Alert.alert('Password too short','Use at least 8 characters.');
    if (authMode==='signup' && password!==confirmPassword) return Alert.alert('Password mismatch','Your passwords do not match.');
    setAuthBusy(true);
    try {
      // Instant account (YouTube/Pinterest style): no verification mail,
      // no waiting room — the session arrives via the auth subscription
      // and the workspace opens right away.
      if (authMode==='signup') await signUpWithFirebasePassword(email,password);
      else await signInWithFirebasePassword(email,password);
    } catch(error) {
      const code = (error as {code?:string}|null)?.code || '';
      const raw = error instanceof Error ? error.message : String(error);
      let message = 'Authentication failed. Please try again.';
      if (code==='auth/invalid-credential'||code==='auth/wrong-password'||code==='auth/user-not-found') message = 'Email or password is incorrect. Check and try again.';
      else if (code==='auth/email-already-in-use') message = 'An account with this email already exists. Sign in instead.';
      else if (code==='auth/weak-password') message = 'Password is too weak. Use at least 8 characters.';
      else if (code==='auth/invalid-email') message = 'That email address does not look valid.';
      else if (code==='auth/too-many-requests') message = 'Too many attempts. Please wait a moment and try again.';
      else if (raw && !/supabase|firebase-set-role|edge function|role claim|service.account/i.test(raw)) message = raw;
      Alert.alert(authMode==='signup'?'Sign-up failed':'Sign-in failed', message);
    } finally { setAuthBusy(false); }
  }
  async function resetPassword() {
    if(!email.trim()) return Alert.alert('Email required','Enter your email address first.');
    setAuthBusy(true);
    try { await sendFirebasePasswordReset(email.trim()); Alert.alert('Password reset email sent','Firebase has sent a password reset link to your email.'); }
    catch(error) { Alert.alert('Password reset failed',error instanceof Error?error.message:String(error)); }
    finally { setAuthBusy(false); }
  }
  async function signOut() { await signOutFromBothAuthProviders(); clearEditor(); }
  async function addAttachment(asset:{uri:string;name:string;mimeType?:string|null;type?:'image'|'video'}) {
    setUploading(true);
    try {
      const mime = asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
      const uploaded = await uploadCreatorMedia(asset.uri,asset.name,mime,'studio-attachments');
      const item:CloudAttachment = {path:uploaded.path,url:uploaded.url,public_id:uploaded.public_id,type:uploaded.type,name:uploaded.name,content_type:mime,bytes:uploaded.bytes};
      setAttachments(current => [...current,item]);
    } catch(error) { Alert.alert('Cloud upload failed',error instanceof Error?error.message:String(error)); }
    finally { setUploading(false); }
  }
  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permission required','Allow photo and video access to attach media.');
    const result = await ImagePicker.launchImageLibraryAsync({mediaTypes:['images','videos'],quality:0.9});
    if(result.canceled) return;
    for(const asset of result.assets) await addAttachment({uri:asset.uri,name:asset.fileName || 'prompt-media',mimeType:asset.mimeType,type:asset.type === 'video'?'video':'image'});
  }
  async function pickFile() {
    const result = await DocumentPicker.getDocumentAsync({type:['image/*','video/*'],copyToCacheDirectory:true,multiple:true});
    if(result.canceled) return;
    for(const asset of result.assets) await addAttachment({uri:asset.uri,name:asset.name,mimeType:asset.mimeType,type:asset.mimeType?.startsWith('video/')?'video':'image'});
  }
  async function saveDraft() {
    if(!title.trim() || !body.trim()) return Alert.alert('Complete your prompt','Add a title and prompt content before saving.');
    setSaving(true);
    try {
      await saveCloudPrompt({id:editing?.id,title,prompt_body:body,category,tags:tags.split(',').map(x=>x.trim()).filter(Boolean),negative_prompt:negative,attachments,collection,is_favorite:editing?.is_favorite || false});
      await refresh(); clearEditor(); Alert.alert('Saved to cloud','Your draft is securely saved in your shared ORYN cloud library.');
    } catch(error) { Alert.alert('Cloud save failed',error instanceof Error?error.message:String(error)); }
    finally { setSaving(false); }
  }
  async function publish(item:CloudPrompt) {
    setPublishing(item.id);
    try { await publishCloudPrompt(item.id); await refresh(); Alert.alert('Published','Your prompt is now available in the creator community.'); }
    catch(error) { Alert.alert('Publish failed',error instanceof Error?error.message:String(error)); }
    finally { setPublishing(null); }
  }
  function remove(item:CloudPrompt) {
    Alert.alert('Delete cloud prompt?', item.published_post_id ? 'This removes the prompt and its public community post, including its uploaded media.' : 'This removes the private cloud prompt and its uploaded media.',[
      {text:'Cancel',style:'cancel'},
      {text:'Delete',style:'destructive',onPress:async()=>{try{if(item.published_post_id){await deleteCreatorPost(item.published_post_id);}else{for(const media of item.attachments)if(media.public_id)await deleteCreatorMedia(media.public_id,media.type);}await deleteCloudPrompt(item.id);await refresh();}catch(error){Alert.alert('Delete failed',error instanceof Error?error.message:String(error));}}}
    ]);
  }

  async function importLegacyLibrary() {
    setImporting(true);
    try {
      const db = await SQLite.openDatabaseAsync('adnan-prompts.db');
      const existing = await listCloudPrompts();
      const known = new Set(existing.flatMap(item => item.tags.filter(tag => tag.startsWith('legacy-import:'))));
      const tableRows = await db.getAllAsync<{name:string}>("SELECT name FROM sqlite_master WHERE type='table'");
      const tables = new Set(tableRows.map(row => row.name));
      let imported = 0, skipped = 0;
      if (tables.has('prompts')) {
        const rows = await db.getAllAsync<any>('SELECT * FROM prompts ORDER BY id ASC');
        for (const row of rows) {
          const marker = 'legacy-import:prompt:' + String(row.id);
          if (known.has(marker)) { skipped++; continue; }
          let media:CloudAttachment[] = [];
          try {
            const old = JSON.parse(row.attachments || '[]');
            for (const item of old) {
              if (!item?.uri) continue;
              if (/^(https?:|blomp:)/i.test(item.uri)) media.push({path:item.uri,type:item.type==='video'?'video':'image',name:item.name});
              else {
                const uploaded = await uploadCreatorMedia(item.uri,item.name || 'legacy-attachment',item.type==='video'?'video/mp4':'image/jpeg','studio-attachments');
                media.push({path:uploaded.path,url:uploaded.url,public_id:uploaded.public_id,type:uploaded.type,name:uploaded.name,content_type:item.type==='video'?'video/mp4':'image/jpeg',bytes:uploaded.bytes});
              }
            }
          } catch (error) { throw new Error('Could not migrate attachments for “'+(row.title||'untitled')+'”: '+String(error)); }
          const oldTags = typeof row.tags === 'string' ? row.tags.split(',').map((x:string)=>x.trim()).filter(Boolean) : [];
          await saveCloudPrompt({title:row.title || 'Imported prompt',prompt_body:row.body || '',category:row.category || 'Other',tags:[...oldTags,marker],negative_prompt:row.negative_prompt || '',attachments:media,collection:row.collection || '',is_favorite:Boolean(row.favorite)});
          imported++;
        }
      }
      if (tables.has('prompt_drafts')) {
        const rows = await db.getAllAsync<any>('SELECT * FROM prompt_drafts ORDER BY updated_at ASC');
        for (const row of rows) {
          const marker = 'legacy-import:draft:' + String(row.id);
          if (known.has(marker)) { skipped++; continue; }
          let media:CloudAttachment[] = [];
          try {
            const old = JSON.parse(row.attachments || '[]');
            for (const item of old) {
              if (!item?.uri) continue;
              if (/^(https?:|blomp:)/i.test(item.uri)) media.push({path:item.uri,type:item.type==='video'?'video':'image',name:item.name});
              else {
                const uploaded = await uploadCreatorMedia(item.uri,item.name || 'legacy-draft-attachment',item.type==='video'?'video/mp4':'image/jpeg','studio-attachments');
                media.push({path:uploaded.path,url:uploaded.url,public_id:uploaded.public_id,type:uploaded.type,name:uploaded.name,content_type:item.type==='video'?'video/mp4':'image/jpeg',bytes:uploaded.bytes});
              }
            }
          } catch (error) { throw new Error('Could not migrate attachments for draft “'+(row.title||'untitled')+'”: '+String(error)); }
          const oldTags = typeof row.tags === 'string' ? row.tags.split(',').map((x:string)=>x.trim()).filter(Boolean) : [];
          await saveCloudPrompt({title:row.title || 'Imported draft',prompt_body:row.body || '',category:row.category || 'Other',tags:[...oldTags,marker],negative_prompt:row.negative_prompt || '',attachments:media,collection:row.collection || '',is_favorite:false});
          imported++;
        }
      }
      await db.closeAsync();
      await refresh();
      Alert.alert('Cloud import complete', imported+' items imported to your account. '+skipped+' previously imported items skipped. Your old local database was not deleted.');
    } catch(error) { Alert.alert('Import incomplete',error instanceof Error?error.message:String(error)); }
    finally { setImporting(false); }
  }

  async function toggleFavorite(item:CloudPrompt) {
    try { await saveCloudPrompt({...item,id:item.id,is_favorite:!item.is_favorite}); await refresh(); }
    catch(error) { Alert.alert('Update failed',String(error)); }
  }

  async function saveStudioResult(studioTitle:string, studioPrompt:string, studioNegative:string, imageUri:string) {
    if (!studioPrompt.trim()) return Alert.alert('Prompt required','Creative Studio se pehle ek prompt generate karo.');
    setSaving(true);
    try {
      const media:CloudAttachment[] = [];
      if (imageUri) {
        const uploaded = await uploadCreatorMedia(imageUri, (studioTitle.trim() || 'studio-reference') + '.jpg', 'image/jpeg', 'studio-attachments');
        media.push({path:uploaded.path,url:uploaded.url,public_id:uploaded.public_id,type:uploaded.type,name:uploaded.name,content_type:'image/jpeg',bytes:uploaded.bytes});
      }
      await saveCloudPrompt({
        title:studioTitle.trim() || 'Creative Studio output',
        prompt_body:studioPrompt,
        category:'AI',
        tags:['creative-studio'],
        negative_prompt:studioNegative,
        attachments:media,
        collection:'Creative Studio',
        is_favorite:false,
      });
      await refresh();
      setTab('library');
      Alert.alert('Saved to ORYN','Your Creative Studio result is now in your cloud library and will sync across Web and Android.');
    } catch(error) {
      Alert.alert('Could not save Studio result',error instanceof Error?error.message:String(error));
    } finally { setSaving(false); }
  }


  if (!session && embedded) return <SafeAreaView style={st.root}><StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={palette.bg}/><View style={{flex:1,alignItems:'center',justifyContent:'center',gap:14,padding:24}}><ActivityIndicator color={orynTheme.cyan} size="large"/><Text style={{color:palette.muted,fontSize:9,fontWeight:'800',letterSpacing:1}}>OPENING YOUR WORKSPACE…</Text></View></SafeAreaView>;

  if (!session) return (
    <SafeAreaView style={st.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={palette.bg} />
      <View style={[st.brand, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <View>
          <Text style={st.logo}>ORYN CRAFT</Text>
          <Text style={st.subtitle}>YOUR PROMPTS · YOUR SPACE</Text>
        </View>
        <ThemeToggle compact />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingBottom: 28 }}>
        <View style={st.authHero}>
          <View style={st.authOrbit}><Text style={st.authOrbitText}>O</Text></View>
          <View style={st.signalPillN}><View style={st.liveDotN} /><Text style={st.signalTextN}>THE NEURAL CREATIVE WORKSPACE</Text></View>
        </View>
        <View style={st.authCard}>
          <Text style={st.authKicker}>{authMode === 'signup' ? 'START YOUR SPACE' : 'WELCOME TO ORYN'}</Text>
          <Text style={st.heading}>{authMode === 'signup' ? 'Create your account' : 'Your creative space, wherever you are.'}</Text>
          <Text style={st.copy}>{authMode === 'signup' ? 'Create your free account in seconds — no verification email, you are in instantly. One library across web and Android.' : 'Sign in once to reach your creative library on web and Android. Keep drafts private and publish only when you are ready.'}</Text>
          <View style={st.authFloatStack}>
            <View style={[st.authMiniCard, st.authMiniCardA]}>
              <Text style={[st.authMiniChip, { color: palette.purple }]}>◫ IMAGES</Text>
              <Text style={st.authMiniTitle}>Editorial portrait direction</Text>
              <Text numberOfLines={2} style={st.authMiniBody}>Soft window light, muted tones, shallow depth of field. Quiet, confident expression.</Text>
            </View>
            <View style={[st.authMiniCard, st.authMiniCardB]}>
              <Text style={st.authMiniKicker}>THIS WEEK IN YOUR LIBRARY</Text>
              <SparkBars values={[2, 4, 3, 6, 5, 8, 7]} color={palette.cyan} />
              <Text style={st.authMiniBody}>Your ideas, quietly growing.</Text>
            </View>
          </View>
          <GoogleSignInButton variant={dark ? 'dark' : 'light'} onError={(error) => Alert.alert('Google sign-in failed', error.message)} style={{ marginBottom: 12 }} />
          <Text style={[st.label, { textAlign: 'center' }]}>OR USE EMAIL & PASSWORD</Text>
          <View style={[st.row, { marginTop: 10 }]}>
            <Pressable onPress={() => setAuthMode('signin')} style={[st.secondary, st.authModeButton, authMode === 'signin' && st.authModeSelected]}><Text style={[st.secondaryText, authMode === 'signin' && st.authModeTextSelected]}>Sign In</Text></Pressable>
            <Pressable onPress={() => setAuthMode('signup')} style={[st.secondary, st.authModeButton, authMode === 'signup' && st.authModeSelected]}><Text style={[st.secondaryText, authMode === 'signup' && st.authModeTextSelected]}>Create account</Text></Pressable>
          </View>
          <Text style={st.label}>EMAIL ADDRESS</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={palette.muted} style={st.input} />
          <Text style={st.label}>PASSWORD</Text>
          <View style={st.inputWrap}>
            <TextInput value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Enter your password'} placeholderTextColor={palette.muted} style={[st.input, st.inputFlex]} />
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}><Text style={st.showToggle}>{showPassword ? 'HIDE' : 'SHOW'}</Text></Pressable>
          </View>
          {authMode === 'signup' ? (<>
            <Text style={st.label}>CONFIRM PASSWORD</Text>
            <View style={st.inputWrap}>
              <TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showConfirm} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" placeholder="Enter your password again" placeholderTextColor={palette.muted} style={[st.input, st.inputFlex]} />
              <Pressable onPress={() => setShowConfirm((v) => !v)} hitSlop={8}><Text style={st.showToggle}>{showConfirm ? 'HIDE' : 'SHOW'}</Text></Pressable>
            </View>
          </>) : null}
          <Pressable disabled={authBusy} onPress={() => void signIn()} style={st.primary}><Text style={st.primaryText}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account  →' : 'Sign in  →'}</Text></Pressable>
          {authMode === 'signin' ? <Pressable disabled={authBusy} onPress={() => void resetPassword()}><Text style={st.link}>Forgot password?</Text></Pressable> : null}
          <View style={st.secureRowN}><Text style={st.secureIconN}>◇</Text><Text style={st.secureTextN}>Encrypted cloud sync · Private by default</Text></View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  return <SafeAreaView style={st.root}><StatusBar barStyle={dark?"light-content":"dark-content"}/>{!embedded ? <View style={st.top}><View><Text style={st.logo}>ORYN CRAFT</Text><Text style={st.subtitle}>YOUR CREATIVE LIBRARY</Text></View><View style={st.row}><ThemeToggle compact/><Pressable onPress={()=>setTab('library')} style={[st.secondary,tab==='library'&&st.chipOn]}><Text style={st.secondaryText}>Library</Text></Pressable><Pressable onPress={()=>setTab('community')} style={[st.secondary,tab==='community'&&st.chipOn]}><Text style={st.secondaryText}>Community</Text></Pressable><Pressable onPress={()=>setTab('studio')} style={[st.secondary,tab==='studio'&&st.chipOn]}><Text style={st.secondaryText}>Studio</Text></Pressable><Pressable onPress={signOut} style={st.secondary}><Text style={st.secondaryText}>Sign out</Text></Pressable></View></View> : null}
    {embedded ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.row,{paddingHorizontal:14,paddingVertical:8}]}><Pressable onPress={()=>setTab('library')} style={[st.secondary,tab==='library'&&st.chipOn]}><Text style={st.secondaryText}>My Library</Text></Pressable><Pressable onPress={()=>setTab('community')} style={[st.secondary,tab==='community'&&st.chipOn]}><Text style={st.secondaryText}>Community</Text></Pressable><Pressable onPress={()=>setTab('studio')} style={[st.secondary,tab==='studio'&&st.chipOn]}><Text style={st.secondaryText}>Creative Studio</Text></Pressable></ScrollView> : null}
    <View style={st.content}>
      {tab==='studio' ? <CreativeStudio onClose={()=>setTab('library')} onSave={(studioTitle,studioPrompt,studioNegative,imageUri)=>{void saveStudioResult(studioTitle,studioPrompt,studioNegative,imageUri);}} /> : tab==='community' ? <AccountHub dark={dark} localPrompts={[]} onMessage={(message,kind)=>{if(kind==='error')Alert.alert('Community',message);else Alert.alert('ORYN Craft',message);}} /> : editorOpen ? <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={st.editor}>
        <ScrollView keyboardShouldPersistTaps="handled">
          <View style={st.row}><Text style={st.heading}>{editing?'Edit cloud prompt':'Create prompt'}</Text><Pressable onPress={clearEditor}><Text style={st.link}>Close</Text></Pressable></View>
          <Text style={st.label}>TITLE</Text><TextInput value={title} onChangeText={setTitle} placeholder="Prompt title" placeholderTextColor={palette.muted} style={st.input}/>
          <Text style={st.label}>PROMPT</Text><TextInput multiline value={body} onChangeText={setBody} textAlignVertical="top" placeholder="Write your prompt…" placeholderTextColor={palette.muted} style={[st.input,st.multiline]}/>
          <Text style={st.label}>CATEGORY</Text><View style={st.chips}>{categories.map(item=><Pressable key={item} onPress={()=>setCategory(item)} style={[st.chip,category===item&&st.chipOn]}><Text style={st.chipText}>{item}</Text></Pressable>)}</View>
          <Text style={st.label}>TAGS (COMMA SEPARATED)</Text><TextInput value={tags} onChangeText={setTags} placeholder="creative, research, coding" placeholderTextColor={palette.muted} style={st.input}/>
          <Text style={st.label}>NEGATIVE PROMPT / AVOID</Text><TextInput multiline value={negative} onChangeText={setNegative} placeholder="Optional" placeholderTextColor={palette.muted} style={[st.input,{minHeight:70}]}/>
          <Text style={st.label}>COLLECTION</Text><TextInput value={collection} onChangeText={setCollection} placeholder="Project or collection name" placeholderTextColor={palette.muted} style={st.input}/>
          <View style={st.row}><Text style={st.label}>CLOUD ATTACHMENTS · {attachments.length}</Text><Pressable disabled={uploading} onPress={pickImage}><Text style={st.link}>＋ Media</Text></Pressable><Pressable disabled={uploading} onPress={pickFile}><Text style={st.link}>＋ File</Text></Pressable></View>
          {uploading?<ActivityIndicator color={palette.purple}/>:null}
          {attachments.map((item,index)=><View key={item.path} style={st.attachment}><Text style={st.copy}>{item.name || item.path}</Text><Pressable onPress={()=>setAttachments(current=>current.filter((_,i)=>i!==index))}><Text style={st.danger}>Remove</Text></Pressable></View>)}
          <Pressable disabled={saving||uploading} onPress={saveDraft} style={st.primary}><Text style={st.primaryText}>{saving?'Saving to cloud…':'Save private cloud draft'}</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView> : <>
        <Pressable onPress={()=>openEditor()} style={st.primary}><Text style={st.primaryText}>＋ Create cloud prompt</Text></Pressable>
        {Platform.OS!=='web'?<Pressable disabled={importing} onPress={()=>void importLegacyLibrary()} style={st.secondary}><Text style={st.secondaryText}>{importing?'Importing old prompts…':'Import your existing on-device prompts'}</Text></Pressable>:null}
        <TextInput value={query} onChangeText={setQuery} placeholder="Search your cloud library…" placeholderTextColor={palette.muted} style={st.input}/>
        <View style={st.chips}>{(['all','draft','published','favorites'] as const).map(item=><Pressable key={item} onPress={()=>setFilter(item)} style={[st.chip,filter===item&&st.chipOn]}><Text style={st.chipText}>{item.toUpperCase()}</Text></Pressable>)}</View>
        {loading?<ActivityIndicator color={palette.purple} style={{marginTop:30}}/>:<FlatList data={visible} keyExtractor={item=>item.id} contentContainerStyle={{paddingBottom:40}} ListHeaderComponent={embedded ? null : (<>
          <View style={st.statGrid}>
            <View style={st.statCardN}>
              <View style={st.statTopN}>
                <View style={[st.statIconN, { borderColor: palette.cyan }]}><Text style={[st.statIconTextN, { color: palette.cyan }]}>⌘</Text></View>
                <Text style={st.statDeltaN}>+{created7Sum} this week</Text>
              </View>
              <Text style={st.statValueN}>{prompts.length}</Text>
              <Text style={st.statLabelN}>Prompts saved</Text>
              <SparkBars values={created7} color={palette.cyan} />
            </View>
            <View style={st.statCardN}>
              <View style={st.statTopN}>
                <View style={[st.statIconN, { borderColor: palette.green }]}><Text style={[st.statIconTextN, { color: palette.green }]}>↗</Text></View>
                <Text style={st.statDeltaN}>{publishedCount ? 'Live now' : 'Nothing shared yet'}</Text>
              </View>
              <Text style={st.statValueN}>{publishedCount}</Text>
              <Text style={st.statLabelN}>Shared with community</Text>
              <SparkBars values={published7} color={palette.green} />
            </View>
            <View style={st.statCardN}>
              <View style={st.statTopN}>
                <View style={[st.statIconN, { borderColor: palette.red }]}><Text style={[st.statIconTextN, { color: palette.red }]}>☆</Text></View>
                <Text style={st.statDeltaN}>{favoriteCount ? 'Your best sparks' : 'Star any prompt'}</Text>
              </View>
              <Text style={st.statValueN}>{favoriteCount}</Text>
              <Text style={st.statLabelN}>Favourites</Text>
              <SparkBars values={favorites7} color={palette.red} />
            </View>
            <View style={st.statCardN}>
              <View style={st.statTopN}>
                <View style={[st.statIconN, { borderColor: palette.purple }]}><Text style={[st.statIconTextN, { color: palette.purple }]}>▣</Text></View>
                <Text style={st.statDeltaN}>{usageTotal} total uses</Text>
              </View>
              <Text style={st.statValueN}>{collectionMapN.size}</Text>
              <Text style={st.statLabelN}>Collections</Text>
              <SparkBars values={collectionBars} color={palette.purple} />
            </View>
          </View>
          <View style={st.activityCardN}>
            <View style={st.cardHeadN}>
              <View>
                <Text style={st.cardHeadTitleN}>Creative activity</Text>
                <Text style={st.cardHeadSubN}>Prompts created · last 7 days</Text>
              </View>
              <View style={st.activityTotalN}>
                <Text style={st.activityTotalNumN}>{created7Sum}</Text>
                <Text style={st.cardHeadSubN}>NEW</Text>
              </View>
            </View>
            <View style={st.chartRowN}>
              {created7.map((v, i) => (
                <View key={i} style={st.chartColN}>
                  <Text style={st.chartValN}>{v > 0 ? v : ''}</Text>
                  <View style={[st.chartBarN, { height: Math.max(6, (v / max7) * 74), backgroundColor: i === 6 ? palette.purple : palette.purple + '59' }]} />
                  <Text style={st.chartDayN}>{dayLabels[i]}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={st.recentCardN}>
            <View style={st.cardHeadN}>
              <View>
                <Text style={st.cardHeadTitleN}>Recent prompts</Text>
                <Text style={st.cardHeadSubN}>Tap one to open it</Text>
              </View>
            </View>
            {recentPrompts.length ? recentPrompts.map((item) => (
              <Pressable key={item.id} onPress={() => openEditor(item)} style={st.recentRowN}>
                <View style={[st.recentDotN, { backgroundColor: categoryColorFor(item.category, dark) }]} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={st.recentTitleN}>{item.title}</Text>
                  <Text style={st.recentSubN}>{item.category} · {formatShortDate(item.updated_at || item.created_at)}</Text>
                </View>
                <View style={[st.recentBadgeN, item.status === 'published' ? st.recentBadgeLiveN : st.recentBadgeDraftN]}>
                  <Text style={[st.recentBadgeTextN, item.status === 'published' ? st.recentBadgeLiveTextN : st.recentBadgeDraftTextN]}>{item.status === 'published' ? 'SHARED' : 'DRAFT'}</Text>
                </View>
              </Pressable>
            )) : <Text style={st.recentEmptyN}>No prompts yet — your first spark will appear here.</Text>}
          </View>
          <Text style={st.librarySectionLabel}>YOUR LIBRARY</Text>
        </>)} ListEmptyComponent={<Text style={st.empty}>No cloud prompts yet. Create your first draft.</Text>} renderItem={({item})=><View style={st.card}>
          <View style={st.row}><Text style={st.cardCategory}>{item.category} · {item.status.toUpperCase()}</Text><Pressable onPress={()=>void toggleFavorite(item)}><Text style={st.link}>{item.is_favorite?'★':'☆'}</Text></Pressable></View>
          <Text style={st.cardTitle}>{item.title}</Text><Text style={st.cardBody} numberOfLines={4}>{item.prompt_body}</Text>
          <Text style={st.meta}>{item.tags.filter(tag=>!tag.startsWith('legacy-import:')).join(' · ')}{item.attachments.length?' · '+item.attachments.length+' cloud files':''}</Text>
          <View style={st.actions}><Pressable onPress={()=>openEditor(item)}><Text style={st.link}>Edit</Text></Pressable><Pressable onPress={()=>remove(item)}><Text style={st.danger}>Delete</Text></Pressable>{item.status!=='published'?<Pressable disabled={publishing===item.id} onPress={()=>void publish(item)}><Text style={st.publish}>{publishing===item.id?'Publishing…':'Publish'}</Text></Pressable>:<Text style={st.published}>Live in community</Text>}</View>
        </View>}/>}
      </>}
    </View>
  </SafeAreaView>;
}

function createStyles(palette:ReturnType<typeof paletteFor>){ return StyleSheet.create({
 root:{flex:1,backgroundColor:palette.bg},brand:{paddingHorizontal:24,paddingTop:40},top:{paddingHorizontal:20,paddingTop:18,paddingBottom:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:palette.line},logo:{fontSize:19,fontWeight:'900',letterSpacing:2,color:palette.text},subtitle:{fontSize:9,letterSpacing:2,color:palette.purple,marginTop:5,fontWeight:'800'},authCard:{margin:20,marginTop:20,padding:22,backgroundColor:palette.panel,borderColor:palette.line,borderWidth:1,borderRadius:22},heading:{fontSize:21,fontWeight:'900',color:palette.text,marginBottom:10},copy:{fontSize:12,lineHeight:19,color:palette.muted,marginBottom:22},label:{fontSize:9,fontWeight:'900',letterSpacing:1.4,color:palette.muted,marginTop:13,marginBottom:7},input:{backgroundColor:palette.panel2,borderWidth:1,borderColor:palette.line,borderRadius:12,padding:13,color:palette.text,fontSize:12,marginBottom:10},multiline:{minHeight:160,textAlignVertical:'top'},authModeButton:{flex:1},authModeSelected:{borderColor:palette.purple,backgroundColor:palette.panel2},authModeTextSelected:{color:palette.text},primary:{backgroundColor:'#8059C8',padding:15,borderRadius:13,alignItems:'center',marginVertical:10},primaryText:{color:'#FFF',fontSize:12,fontWeight:'900'},secondary:{borderColor:palette.line,borderWidth:1,paddingHorizontal:12,paddingVertical:9,borderRadius:10},secondaryText:{color:palette.muted,fontSize:10,fontWeight:'800'},content:{flex:1,paddingHorizontal:16,paddingTop:12},editor:{flex:1,backgroundColor:palette.panel,borderRadius:18,borderWidth:1,borderColor:palette.line,padding:14},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},link:{color:palette.purple,fontWeight:'900',fontSize:11},danger:{color:palette.red,fontWeight:'800',fontSize:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:7,marginVertical:9},chip:{paddingHorizontal:11,paddingVertical:8,borderRadius:18,borderWidth:1,borderColor:palette.line,backgroundColor:palette.panel2},chipOn:{borderColor:palette.purple,backgroundColor:'#302441'},chipText:{fontSize:9,color:palette.text,fontWeight:'800'},metrics:{flexDirection:'row',justifyContent:'space-around',padding:14,backgroundColor:palette.panel,borderRadius:16,borderWidth:1,borderColor:palette.line,marginBottom:10},metricNum:{fontSize:21,color:palette.text,fontWeight:'900',textAlign:'center'},metricLabel:{fontSize:8,color:palette.muted,letterSpacing:1,fontWeight:'800',marginTop:3},card:{backgroundColor:palette.panel,borderColor:palette.line,borderWidth:1,borderRadius:17,padding:15,marginVertical:7},cardCategory:{fontSize:9,color:palette.purple,fontWeight:'900',letterSpacing:1},cardTitle:{fontSize:16,color:palette.text,fontWeight:'900',marginTop:8},cardBody:{fontSize:11,color:palette.muted,lineHeight:17,marginTop:7},meta:{fontSize:9,color:palette.muted,marginTop:8},actions:{flexDirection:'row',alignItems:'center',gap:18,borderTopWidth:1,borderColor:palette.line,marginTop:12,paddingTop:11},publish:{color:palette.green,fontSize:11,fontWeight:'900'},published:{color:palette.green,fontSize:9,fontWeight:'800'},attachment:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:9,borderRadius:9,backgroundColor:palette.panel2,marginBottom:7},empty:{textAlign:'center',color:palette.muted,marginTop:35,fontSize:12},
authHero:{alignItems:'center',gap:12,marginBottom:4},
authOrbit:{width:64,height:64,borderRadius:32,borderWidth:1,borderColor:palette.purple,backgroundColor:palette.panel2,alignItems:'center',justifyContent:'center'},
authOrbitText:{fontSize:26,fontWeight:'900',color:palette.purple},
signalPillN:{flexDirection:'row',alignItems:'center',gap:7,borderWidth:1,borderColor:palette.line,borderRadius:999,paddingHorizontal:12,paddingVertical:6,backgroundColor:palette.panel},
liveDotN:{width:7,height:7,borderRadius:4,backgroundColor:palette.green},
signalTextN:{fontSize:8,fontWeight:'900',letterSpacing:1.4,color:palette.muted},
authKicker:{fontSize:9,fontWeight:'900',letterSpacing:1.6,color:palette.purple,marginBottom:8},
authFloatStack:{position:'relative',height:168,marginBottom:18},
authMiniCard:{position:'absolute',backgroundColor:palette.panel2,borderWidth:1,borderColor:palette.line,borderRadius:18,padding:14},
authMiniCardA:{top:0,left:0,width:'70%',transform:[{rotate:'-2deg'}]},
authMiniCardB:{bottom:0,right:0,width:'62%',transform:[{rotate:'1.5deg'}]},
authMiniChip:{fontSize:8,fontWeight:'900',letterSpacing:1,marginBottom:8},
authMiniTitle:{fontSize:14,fontWeight:'800',color:palette.text},
authMiniBody:{fontSize:11,lineHeight:16,color:palette.muted,marginTop:6},
authMiniKicker:{fontSize:8,fontWeight:'900',letterSpacing:1.2,color:palette.muted,marginBottom:8},
inputWrap:{flexDirection:'row',alignItems:'center',gap:8},
inputFlex:{flex:1},
showToggle:{fontSize:9,fontWeight:'900',letterSpacing:1,color:palette.purple,paddingVertical:6},
secureRowN:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginTop:18},
secureIconN:{color:palette.muted,fontSize:11},
secureTextN:{color:palette.muted,fontSize:10,fontWeight:'700'},
statGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginTop:4,marginBottom:12},
statCardN:{flexGrow:1,flexBasis:'46%',backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:18,padding:14},
statTopN:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:8},
statIconN:{width:32,height:32,borderRadius:10,borderWidth:1,alignItems:'center',justifyContent:'center'},
statIconTextN:{fontSize:14,fontWeight:'800'},
statDeltaN:{color:palette.muted,fontSize:9,fontWeight:'700'},
statValueN:{fontSize:26,fontWeight:'900',color:palette.text},
statLabelN:{fontSize:10,fontWeight:'700',color:palette.muted,marginTop:2,marginBottom:10},
activityCardN:{backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:18,padding:16,marginBottom:12},
recentCardN:{backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:18,padding:16,marginBottom:6},
cardHeadN:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12},
cardHeadTitleN:{fontSize:15,fontWeight:'800',color:palette.text},
cardHeadSubN:{fontSize:10,fontWeight:'700',color:palette.muted,marginTop:2},
activityTotalN:{alignItems:'flex-end'},
activityTotalNumN:{fontSize:20,fontWeight:'900',color:palette.text},
chartRowN:{flexDirection:'row',alignItems:'flex-end',gap:10,height:118},
chartColN:{flex:1,alignItems:'center',justifyContent:'flex-end',height:'100%'},
chartValN:{fontSize:10,fontWeight:'800',color:palette.muted,marginBottom:5},
chartBarN:{width:'100%',maxWidth:32,borderRadius:8},
chartDayN:{fontSize:10,fontWeight:'800',color:palette.muted,marginTop:7},
recentRowN:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10,borderBottomWidth:1,borderColor:palette.line},
recentDotN:{width:9,height:9,borderRadius:5},
recentTitleN:{fontSize:13,fontWeight:'700',color:palette.text},
recentSubN:{fontSize:10,color:palette.muted,marginTop:1},
recentBadgeN:{borderRadius:999,paddingHorizontal:8,paddingVertical:3,borderWidth:1},
recentBadgeLiveN:{borderColor:palette.green,backgroundColor:palette.panel2},
recentBadgeDraftN:{borderColor:palette.line,backgroundColor:palette.panel2},
recentBadgeTextN:{fontSize:8,fontWeight:'900',letterSpacing:0.5},
recentBadgeLiveTextN:{color:palette.green},
recentBadgeDraftTextN:{color:palette.muted},
recentEmptyN:{color:palette.muted,fontSize:12,lineHeight:18,paddingVertical:8},
librarySectionLabel:{fontSize:9,fontWeight:'900',letterSpacing:1.6,color:palette.muted,marginTop:14,marginBottom:2}
}); }
