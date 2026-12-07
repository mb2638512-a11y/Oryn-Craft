import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as SQLite from 'expo-sqlite';
import { getSupabase } from './src/backend/client';
import { deleteCloudPrompt, listCloudPrompts, publishCloudPrompt, saveCloudPrompt, subscribeToCloudPrompts, type CloudPrompt } from './src/backend/library';
import { deleteCreatorMedia, deleteCreatorPost, uploadCreatorMedia } from './src/backend/social';
import AccountHub from './src/backend/AccountHub';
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
const palette = { bg:'#0D0B14', panel:'#191522', panel2:'#241E31', line:'#393047', text:'#F7F3FC', muted:'#AAA1B8', purple:'#B99BFF', green:'#71DDB6', red:'#FF879D' };

export default function CloudOnlyApp() {
  const [session,setSession] = useState<any>(null);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [confirmPassword,setConfirmPassword] = useState('');
  const [newPassword,setNewPassword] = useState('');
  const [passwordRecovery,setPasswordRecovery] = useState(false);
  const [authProvider,setAuthProvider] = useState<'supabase'|'firebase'>('supabase');
  const [authMode,setAuthMode] = useState<'signin'|'signup'>('signin');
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
  const [tab,setTab] = useState<'library'|'community'>('library');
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
    const supabase = getSupabase();
    let active = true;
    const handleUrl = async (url:string | null) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        if (code) {
          const {error} = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }
      } catch (error) { Alert.alert('Sign-in link error',error instanceof Error?error.message:String(error)); }
    };
    void supabase.auth.getSession().then(({data}) => {
      if(active) setSession((current: any) => data.session || (current?.provider === 'firebase' ? current : null));
    });
    const unsubscribeFirebase = subscribeToFirebaseAuth(user => {
      if (user) setSession({ user: { id: user.uid, email: user.email }, provider: 'firebase' });
      else setSession((current: any) => current?.provider === 'firebase' ? null : current);
    });
    void Linking.getInitialURL().then(handleUrl);
    const linkSubscription = Linking.addEventListener('url',event => { void handleUrl(event.url); });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event,next) => {
      setSession((current: any) => next || (current?.provider === 'firebase' ? current : null));
      if(event==='PASSWORD_RECOVERY') setPasswordRecovery(true);
    });
    return () => { active = false; unsubscribeFirebase(); linkSubscription.remove(); subscription.unsubscribe(); };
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
      if(authProvider==='firebase') {
        if(authMode==='signup') {
          await signUpWithFirebasePassword(email,password);
          Alert.alert('Account created','Your Firebase account is ready. Check your email to verify your address.');
        } else {
          await signInWithFirebasePassword(email,password);
        }
      } else if(authMode==='signup') {
        const {data,error}=await getSupabase().auth.signUp({email:email.trim(),password,options:{emailRedirectTo:'oryn-craft://auth/callback'}});
        if(error) throw error;
        if(!data.session) Alert.alert('Confirm your email','Supabase sent you an email confirmation link. Open it on this device, then sign in.');
      } else {
        const {error}=await getSupabase().auth.signInWithPassword({email:email.trim(),password});
        if(error) throw error;
      }
    } catch(error) {
      Alert.alert(authMode==='signup'?'Sign-up failed':'Sign-in failed',error instanceof Error?error.message:String(error));
    } finally { setAuthBusy(false); }
  }
  async function sendSupabaseMagicLink() {
    if(!email.trim()) return Alert.alert('Email required','Enter your email address first.');
    setAuthBusy(true);
    try {
      const {error}=await getSupabase().auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:'oryn-craft://auth/callback',shouldCreateUser:false}});
      if(error) throw error;
      Alert.alert('Check your email','Your Supabase sign-in link has been sent.');
    } catch(error) { Alert.alert('Could not send link',error instanceof Error?error.message:String(error)); }
    finally { setAuthBusy(false); }
  }
  async function resetPassword() {
    if(!email.trim()) return Alert.alert('Email required','Enter your email address first.');
    setAuthBusy(true);
    try {
      if(authProvider==='firebase') {
        await sendFirebasePasswordReset(email);
        Alert.alert('Password reset email sent','Firebase has sent a password reset link to your email.');
      } else {
        const {error}=await getSupabase().auth.resetPasswordForEmail(email.trim(),{redirectTo:'oryn-craft://auth/callback'});
        if(error) throw error;
        Alert.alert('Check your email','Supabase sent a password reset link.');
      }
    } catch(error) { Alert.alert('Password reset failed',error instanceof Error?error.message:String(error)); }
    finally { setAuthBusy(false); }
  }
  async function updateSupabasePassword() {
    if(newPassword.length<8) return Alert.alert('Password too short','Use at least 8 characters.');
    setAuthBusy(true);
    try {
      const {error}=await getSupabase().auth.updateUser({password:newPassword});
      if(error) throw error;
      setPasswordRecovery(false);
      setNewPassword('');
      Alert.alert('Password updated','Your Supabase password has been changed.');
    } catch(error) { Alert.alert('Password update failed',error instanceof Error?error.message:String(error)); }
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

  if(passwordRecovery) return <SafeAreaView style={st.root}><StatusBar barStyle="light-content"/><View style={st.authCard}><Text style={st.heading}>Choose a new Supabase password</Text><Text style={st.copy}>Your recovery link is verified. Set a new password to finish.</Text><Text style={st.label}>NEW PASSWORD</Text><TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor={palette.muted} style={st.input}/><Pressable disabled={authBusy} onPress={updateSupabasePassword} style={st.primary}><Text style={st.primaryText}>{authBusy?'Updating…':'Update password'}</Text></Pressable></View></SafeAreaView>;

  if (!session) return <SafeAreaView style={st.root}><StatusBar barStyle="light-content"/><View style={st.brand}><Text style={st.logo}>ORYN CRAFT</Text><Text style={st.subtitle}>CLOUD CREATOR WORKSPACE</Text></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:32}}><View style={st.authCard}><Text style={st.heading}>Your prompts. Everywhere.</Text><Text style={st.copy}>{authProvider==='firebase'?'Firebase manages this account. Supabase uses its Firebase third-party token for cloud data access.':'Supabase manages this email account and its session. Google sign-in is handled by Firebase.'}</Text><GoogleSignInButton variant="dark" onError={error=>Alert.alert('Google sign-in failed',error.message)} style={{marginBottom:12}}/><Text style={[st.label,{textAlign:'center'}]}>OR USE EMAIL & PASSWORD</Text><View style={st.row}><Pressable onPress={()=>setAuthProvider('supabase')} style={[st.secondary,{flex:1,borderColor:authProvider==='supabase'?palette.purple:palette.line}]}><Text style={st.secondaryText}>Supabase</Text></Pressable><Pressable onPress={()=>setAuthProvider('firebase')} style={[st.secondary,{flex:1,borderColor:authProvider==='firebase'?palette.purple:palette.line}]}><Text style={st.secondaryText}>Firebase</Text></Pressable></View><View style={[st.row,{marginTop:10}]}><Pressable onPress={()=>setAuthMode('signin')} style={[st.secondary,{flex:1,borderColor:authMode==='signin'?palette.purple:palette.line}]}><Text style={st.secondaryText}>Sign In</Text></Pressable><Pressable onPress={()=>setAuthMode('signup')} style={[st.secondary,{flex:1,borderColor:authMode==='signup'?palette.purple:palette.line}]}><Text style={st.secondaryText}>Sign Up</Text></Pressable></View><Text style={st.label}>EMAIL ADDRESS</Text><TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={palette.muted} style={st.input}/><Text style={st.label}>PASSWORD</Text><TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor={palette.muted} style={st.input}/>{authMode==='signup'?<><Text style={st.label}>CONFIRM PASSWORD</Text><TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" placeholder="Repeat password" placeholderTextColor={palette.muted} style={st.input}/></>:null}<Pressable disabled={authBusy} onPress={signIn} style={st.primary}><Text style={st.primaryText}>{authBusy?'Please wait…':authMode==='signup'?'Create account':'Sign in'}</Text></Pressable>{authMode==='signin'?<Pressable disabled={authBusy} onPress={resetPassword}><Text style={st.link}>Forgot password?</Text></Pressable>:null}{authMode==='signin'&&authProvider==='supabase'?<Pressable disabled={authBusy} onPress={sendSupabaseMagicLink} style={{marginTop:12}}><Text style={st.link}>Or email me a sign-in link</Text></Pressable>:null}</View></ScrollView></SafeAreaView>;

  return <SafeAreaView style={st.root}><StatusBar barStyle="light-content"/><View style={st.top}><View><Text style={st.logo}>ORYN CRAFT</Text><Text style={st.subtitle}>ONE CLOUD · WEB + ANDROID</Text></View><View style={st.row}><Pressable onPress={()=>setTab(value=>value==='library'?'community':'library')} style={st.secondary}><Text style={st.secondaryText}>{tab==='library'?'Community':'My Library'}</Text></Pressable><Pressable onPress={signOut} style={st.secondary}><Text style={st.secondaryText}>Sign out</Text></Pressable></View></View>
    <View style={st.content}>
      {tab==='community' ? <AccountHub dark localPrompts={[]} onMessage={(message,kind)=>{if(kind==='error')Alert.alert('Community',message);else Alert.alert('ORYN Craft',message);}} /> : editorOpen ? <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={st.editor}>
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
        <View style={st.metrics}><View><Text style={st.metricNum}>{prompts.length}</Text><Text style={st.metricLabel}>CLOUD PROMPTS</Text></View><View><Text style={st.metricNum}>{prompts.filter(p=>p.status==='draft').length}</Text><Text style={st.metricLabel}>PRIVATE DRAFTS</Text></View><View><Text style={st.metricNum}>{prompts.filter(p=>p.status==='published').length}</Text><Text style={st.metricLabel}>PUBLISHED</Text></View></View>
        <Pressable onPress={()=>openEditor()} style={st.primary}><Text style={st.primaryText}>＋ Create cloud prompt</Text></Pressable>
        {Platform.OS!=='web'?<Pressable disabled={importing} onPress={()=>void importLegacyLibrary()} style={st.secondary}><Text style={st.secondaryText}>{importing?'Importing old prompts…':'Import old on-device library to cloud'}</Text></Pressable>:null}
        <TextInput value={query} onChangeText={setQuery} placeholder="Search your cloud library…" placeholderTextColor={palette.muted} style={st.input}/>
        <View style={st.chips}>{(['all','draft','published','favorites'] as const).map(item=><Pressable key={item} onPress={()=>setFilter(item)} style={[st.chip,filter===item&&st.chipOn]}><Text style={st.chipText}>{item.toUpperCase()}</Text></Pressable>)}</View>
        {loading?<ActivityIndicator color={palette.purple} style={{marginTop:30}}/>:<FlatList data={visible} keyExtractor={item=>item.id} contentContainerStyle={{paddingBottom:40}} ListEmptyComponent={<Text style={st.empty}>No cloud prompts yet. Create your first draft.</Text>} renderItem={({item})=><View style={st.card}>
          <View style={st.row}><Text style={st.cardCategory}>{item.category} · {item.status.toUpperCase()}</Text><Pressable onPress={()=>void toggleFavorite(item)}><Text style={st.link}>{item.is_favorite?'★':'☆'}</Text></Pressable></View>
          <Text style={st.cardTitle}>{item.title}</Text><Text style={st.cardBody} numberOfLines={4}>{item.prompt_body}</Text>
          <Text style={st.meta}>{item.tags.filter(tag=>!tag.startsWith('legacy-import:')).join(' · ')}{item.attachments.length?' · '+item.attachments.length+' cloud files':''}</Text>
          <View style={st.actions}><Pressable onPress={()=>openEditor(item)}><Text style={st.link}>Edit</Text></Pressable><Pressable onPress={()=>remove(item)}><Text style={st.danger}>Delete</Text></Pressable>{item.status!=='published'?<Pressable disabled={publishing===item.id} onPress={()=>void publish(item)}><Text style={st.publish}>{publishing===item.id?'Publishing…':'Publish'}</Text></Pressable>:<Text style={st.published}>Live in community</Text>}</View>
        </View>}/>}
      </>}
    </View>
  </SafeAreaView>;
}

const st=StyleSheet.create({
 root:{flex:1,backgroundColor:palette.bg},brand:{paddingHorizontal:24,paddingTop:40},top:{paddingHorizontal:20,paddingTop:18,paddingBottom:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:palette.line},logo:{fontSize:19,fontWeight:'900',letterSpacing:2,color:palette.text},subtitle:{fontSize:9,letterSpacing:2,color:palette.purple,marginTop:5,fontWeight:'800'},authCard:{margin:20,marginTop:50,padding:22,backgroundColor:palette.panel,borderColor:palette.line,borderWidth:1,borderRadius:22},heading:{fontSize:21,fontWeight:'900',color:palette.text,marginBottom:10},copy:{fontSize:12,lineHeight:19,color:palette.muted,marginBottom:22},label:{fontSize:9,fontWeight:'900',letterSpacing:1.4,color:palette.muted,marginTop:13,marginBottom:7},input:{backgroundColor:palette.panel2,borderWidth:1,borderColor:palette.line,borderRadius:12,padding:13,color:palette.text,fontSize:12,marginBottom:10},multiline:{minHeight:160,textAlignVertical:'top'},primary:{backgroundColor:'#8059C8',padding:15,borderRadius:13,alignItems:'center',marginVertical:10},primaryText:{color:'#FFF',fontSize:12,fontWeight:'900'},secondary:{borderColor:palette.line,borderWidth:1,paddingHorizontal:12,paddingVertical:9,borderRadius:10},secondaryText:{color:palette.muted,fontSize:10,fontWeight:'800'},content:{flex:1,paddingHorizontal:16,paddingTop:12},editor:{flex:1,backgroundColor:palette.panel,borderRadius:18,borderWidth:1,borderColor:palette.line,padding:14},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},link:{color:palette.purple,fontWeight:'900',fontSize:11},danger:{color:palette.red,fontWeight:'800',fontSize:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:7,marginVertical:9},chip:{paddingHorizontal:11,paddingVertical:8,borderRadius:18,borderWidth:1,borderColor:palette.line,backgroundColor:palette.panel2},chipOn:{borderColor:palette.purple,backgroundColor:'#302441'},chipText:{fontSize:9,color:palette.text,fontWeight:'800'},metrics:{flexDirection:'row',justifyContent:'space-around',padding:14,backgroundColor:palette.panel,borderRadius:16,borderWidth:1,borderColor:palette.line,marginBottom:10},metricNum:{fontSize:21,color:palette.text,fontWeight:'900',textAlign:'center'},metricLabel:{fontSize:8,color:palette.muted,letterSpacing:1,fontWeight:'800',marginTop:3},card:{backgroundColor:palette.panel,borderColor:palette.line,borderWidth:1,borderRadius:17,padding:15,marginVertical:7},cardCategory:{fontSize:9,color:palette.purple,fontWeight:'900',letterSpacing:1},cardTitle:{fontSize:16,color:palette.text,fontWeight:'900',marginTop:8},cardBody:{fontSize:11,color:palette.muted,lineHeight:17,marginTop:7},meta:{fontSize:9,color:palette.muted,marginTop:8},actions:{flexDirection:'row',alignItems:'center',gap:18,borderTopWidth:1,borderColor:palette.line,marginTop:12,paddingTop:11},publish:{color:palette.green,fontSize:11,fontWeight:'900'},published:{color:palette.green,fontSize:9,fontWeight:'800'},attachment:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:9,borderRadius:9,backgroundColor:palette.panel2,marginBottom:7},empty:{textAlign:'center',color:palette.muted,marginTop:35,fontSize:12}
});
