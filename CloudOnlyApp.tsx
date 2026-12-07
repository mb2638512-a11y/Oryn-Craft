import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as SQLite from 'expo-sqlite';
import { getSupabase } from './src/backend/client';
import { deleteCloudPrompt, listCloudPrompts, publishCloudPrompt, saveCloudPrompt, subscribeToCloudPrompts, type CloudPrompt } from './src/backend/library';
import { deleteCreatorMedia, deleteCreatorPost, uploadCreatorMedia } from './src/backend/social';
import AccountHub from './src/backend/AccountHub';

type CloudAttachment = CloudPrompt['attachments'][number];
type Filter = 'all' | 'draft' | 'published' | 'favorites';
type Tab = 'library' | 'community';

const categories = ['AI', 'Coding', 'Business', 'Images', 'Videos', 'Writing', 'Marketing', 'Study', 'Productivity', 'Other'];
const theme = {
  bg: '#07070A', surface: '#111116', raised: '#17171E', soft: '#1D1D25', line: '#292934',
  text: '#F8F7FC', muted: '#9B9BA8', dim: '#6F6F7C', violet: '#8B5CF6', violet2: '#B69AFF',
  cyan: '#62E6FF', coral: '#FF7597', green: '#B8F36B', yellow: '#FFD46B',
};

export default function CloudOnlyApp() {
  const { width } = useWindowDimensions();
  const desktop = width >= 1100;
  const columns = width >= 1500 ? 4 : width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [prompts, setPrompts] = useState<CloudPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [editing, setEditing] = useState<CloudPrompt | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('AI');
  const [tags, setTags] = useState('');
  const [negative, setNegative] = useState('');
  const [collection, setCollection] = useState('');
  const [attachments, setAttachments] = useState<CloudAttachment[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [tab, setTab] = useState<Tab>('library');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setPrompts(await listCloudPrompts()); }
    catch (error) { Alert.alert('Cloud library unavailable', error instanceof Error ? error.message : 'Could not load your cloud library.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;
    const handleUrl = async (url: string | null) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }
      } catch (error) { Alert.alert('Sign-in link error', error instanceof Error ? error.message : String(error)); }
    };
    void supabase.auth.getSession().then(({ data }) => { if (active) setSession(data.session); });
    void Linking.getInitialURL().then(handleUrl);
    const linkSubscription = Linking.addEventListener('url', event => { void handleUrl(event.url); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { active = false; linkSubscription.remove(); subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session) { setPrompts([]); setLoading(false); return; }
    void refresh();
    let unsubscribe: (() => void) | undefined;
    void subscribeToCloudPrompts(() => { void refresh(); }).then(fn => { unsubscribe = fn; }).catch(error => Alert.alert('Realtime unavailable', String(error)));
    return () => { unsubscribe?.(); };
  }, [session?.user?.id, refresh]);

  const visible = useMemo(() => prompts.filter(item => {
    const matchesFilter = filter === 'all' || (filter === 'draft' && item.status === 'draft') || (filter === 'published' && item.status === 'published') || (filter === 'favorites' && item.is_favorite);
    const term = query.trim().toLowerCase();
    return matchesFilter && (!term || [item.title, item.prompt_body, item.category, item.collection, ...item.tags].join(' ').toLowerCase().includes(term));
  }), [prompts, filter, query]);

  const masonry = useMemo(() => {
    const groups: CloudPrompt[][] = Array.from({ length: columns }, () => []);
    visible.forEach((item, index) => groups[index % columns].push(item));
    return groups;
  }, [visible, columns]);

  function clearEditor() {
    setEditorOpen(false); setEditing(null); setTitle(''); setBody(''); setCategory('AI'); setTags(''); setNegative(''); setCollection(''); setAttachments([]);
  }

  function openEditor(item?: CloudPrompt) {
    setEditorOpen(true); setEditing(item || null); setTab('library');
    setTitle(item?.title || ''); setBody(item?.prompt_body || ''); setCategory(item?.category || 'AI');
    setTags((item?.tags || []).join(', ')); setNegative(item?.negative_prompt || '');
    setCollection(item?.collection || ''); setAttachments(item?.attachments || []);
  }

  async function signIn() {
    if (!email.trim()) return Alert.alert('Email required', 'Enter your email to receive a secure sign-in link.');
    setAuthBusy(true);
    try {
      const { error } = await getSupabase().auth.signInWithOtp({ email: email.trim(), options: Platform.OS === 'web' ? {} : { emailRedirectTo: 'oryn-craft://auth/callback' } });
      if (error) throw error;
      Alert.alert('Check your inbox', 'Your private sign-in link is ready. Open it on this device to continue.');
    } catch (error) { Alert.alert('Sign-in failed', error instanceof Error ? error.message : String(error)); }
    finally { setAuthBusy(false); }
  }

  async function signOut() { await getSupabase().auth.signOut(); clearEditor(); }

  async function addAttachment(asset: { uri: string; name: string; mimeType?: string | null; type?: 'image' | 'video' }) {
    setUploading(true);
    try {
      const mime = asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
      const uploaded = await uploadCreatorMedia(asset.uri, asset.name, mime, 'studio-attachments');
      const item: CloudAttachment = { path: uploaded.path, url: uploaded.url, public_id: uploaded.public_id, type: uploaded.type, name: uploaded.name, content_type: mime, bytes: uploaded.bytes };
      setAttachments(current => [...current, item]);
    } catch (error) { Alert.alert('Cloud upload failed', error instanceof Error ? error.message : String(error)); }
    finally { setUploading(false); }
  }

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permission required', 'Allow photo and video access to attach media.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.9 });
    if (result.canceled) return;
    for (const asset of result.assets) await addAttachment({ uri: asset.uri, name: asset.fileName || 'prompt-media', mimeType: asset.mimeType, type: asset.type === 'video' ? 'video' : 'image' });
  }

  async function pickFile() {
    const result = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'video/*'], copyToCacheDirectory: true, multiple: true });
    if (result.canceled) return;
    for (const asset of result.assets) await addAttachment({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, type: asset.mimeType?.startsWith('video/') ? 'video' : 'image' });
  }

  async function saveDraft() {
    if (!title.trim() || !body.trim()) return Alert.alert('Complete your prompt', 'Add a title and prompt content before saving.');
    setSaving(true);
    try {
      await saveCloudPrompt({ id: editing?.id, title, prompt_body: body, category, tags: tags.split(',').map(x => x.trim()).filter(Boolean), negative_prompt: negative, attachments, collection, is_favorite: editing?.is_favorite || false });
      await refresh(); clearEditor(); Alert.alert('Saved to your cloud', 'Your private draft is synced across ORYN Craft.');
    } catch (error) { Alert.alert('Cloud save failed', error instanceof Error ? error.message : String(error)); }
    finally { setSaving(false); }
  }

  async function publish(item: CloudPrompt) {
    setPublishing(item.id);
    try { await publishCloudPrompt(item.id); await refresh(); Alert.alert('Published', 'Your prompt is now live in the creator community.'); }
    catch (error) { Alert.alert('Publish failed', error instanceof Error ? error.message : String(error)); }
    finally { setPublishing(null); }
  }

  function remove(item: CloudPrompt) {
    Alert.alert('Delete cloud prompt?', item.published_post_id ? 'This removes the prompt, public post, and uploaded media.' : 'This permanently removes the private cloud prompt and its uploaded media.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          if (item.published_post_id) await deleteCreatorPost(item.published_post_id);
          else for (const media of item.attachments) if (media.public_id) await deleteCreatorMedia(media.public_id, media.type);
          await deleteCloudPrompt(item.id); await refresh();
        } catch (error) { Alert.alert('Delete failed', error instanceof Error ? error.message : String(error)); }
      } },
    ]);
  }

  async function toggleFavorite(item: CloudPrompt) {
    try { await saveCloudPrompt({ ...item, id: item.id, is_favorite: !item.is_favorite }); await refresh(); }
    catch (error) { Alert.alert('Update failed', String(error)); }
  }

  async function importLegacyLibrary() {
    setImporting(true);
    try {
      const db = await SQLite.openDatabaseAsync('adnan-prompts.db');
      const existing = await listCloudPrompts();
      const known = new Set(existing.flatMap(item => item.tags.filter(tag => tag.startsWith('legacy-import:'))));
      const tableRows = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'");
      const tables = new Set(tableRows.map(row => row.name));
      let imported = 0, skipped = 0;
      for (const table of ['prompts', 'prompt_drafts']) {
        if (!tables.has(table)) continue;
        const rows = await db.getAllAsync<any>(`SELECT * FROM ${table} ORDER BY ${table === 'prompts' ? 'id ASC' : 'updated_at ASC'}`);
        for (const row of rows) {
          const marker = `legacy-import:${table === 'prompts' ? 'prompt' : 'draft'}:${String(row.id)}`;
          if (known.has(marker)) { skipped++; continue; }
          const media: CloudAttachment[] = [];
          const old = JSON.parse(row.attachments || '[]');
          for (const item of old) {
            if (!item?.uri) continue;
            if (/^(https?:|blomp:)/i.test(item.uri)) media.push({ path: item.uri, type: item.type === 'video' ? 'video' : 'image', name: item.name });
            else {
              const uploaded = await uploadCreatorMedia(item.uri, item.name || 'legacy-attachment', item.type === 'video' ? 'video/mp4' : 'image/jpeg', 'studio-attachments');
              media.push({ path: uploaded.path, url: uploaded.url, public_id: uploaded.public_id, type: uploaded.type, name: uploaded.name, content_type: item.type === 'video' ? 'video/mp4' : 'image/jpeg', bytes: uploaded.bytes });
            }
          }
          const oldTags = typeof row.tags === 'string' ? row.tags.split(',').map((x: string) => x.trim()).filter(Boolean) : [];
          await saveCloudPrompt({ title: row.title || 'Imported prompt', prompt_body: row.body || '', category: row.category || 'Other', tags: [...oldTags, marker], negative_prompt: row.negative_prompt || '', attachments: media, collection: row.collection || '', is_favorite: Boolean(row.favorite) });
          imported++;
        }
      }
      await db.closeAsync(); await refresh();
      Alert.alert('Cloud import complete', `${imported} items imported. ${skipped} existing items skipped. Your old database was not deleted.`);
    } catch (error) { Alert.alert('Import incomplete', error instanceof Error ? error.message : String(error)); }
    finally { setImporting(false); }
  }

  if (!session) return <AuthScreen email={email} setEmail={setEmail} busy={authBusy} onSubmit={signIn} compact={width < 760} />;

  const initials = (session.user.email || 'O').slice(0, 1).toUpperCase();

  return <SafeAreaView style={st.root}>
    <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
    <View style={st.shell}>
      {desktop ? <Sidebar tab={tab} setTab={value => { setTab(value); clearEditor(); }} initials={initials} onCreate={() => openEditor()} onSignOut={signOut} /> : null}
      <View style={st.main}>
        <TopBar desktop={desktop} tab={tab} initials={initials} onCreate={() => openEditor()} onSignOut={signOut} />
        {tab === 'community' ? <View style={st.community}><AccountHub dark localPrompts={[]} onMessage={(message, kind) => Alert.alert(kind === 'error' ? 'Community' : 'ORYN Craft', message)} /></View>
          : editorOpen ? <Editor editing={editing} title={title} setTitle={setTitle} body={body} setBody={setBody} category={category} setCategory={setCategory} tags={tags} setTags={setTags} negative={negative} setNegative={setNegative} collection={collection} setCollection={setCollection} attachments={attachments} setAttachments={setAttachments} uploading={uploading} saving={saving} onMedia={pickImage} onFile={pickFile} onSave={saveDraft} onClose={clearEditor} />
          : <ScrollView style={st.scroll} contentContainerStyle={st.scrollContent} showsVerticalScrollIndicator={false}>
              <DashboardHeader prompts={prompts} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} onCreate={() => openEditor()} importing={importing} onImport={importLegacyLibrary} compact={width < 700} />
              {loading ? <View style={st.loading}><ActivityIndicator color={theme.cyan} size="large" /><Text style={st.loadingText}>Mapping your creative cloud…</Text></View>
                : visible.length === 0 ? <EmptyState query={query} onCreate={() => openEditor()} />
                : <View style={st.masonry}>{masonry.map((group, index) => <View key={`column-${index}`} style={st.masonryColumn}>{group.map(item => <PromptCard key={item.id} item={item} publishing={publishing === item.id} onFavorite={() => void toggleFavorite(item)} onEdit={() => openEditor(item)} onDelete={() => remove(item)} onPublish={() => void publish(item)} />)}</View>)}</View>}
              <View style={st.feedEnd}><View style={st.feedLine} /><Text style={st.feedEndText}>YOUR IDEAS ARE IN SYNC</Text><View style={st.feedLine} /></View>
            </ScrollView>}
        {!desktop && !editorOpen ? <BottomNav tab={tab} setTab={setTab} onCreate={() => openEditor()} /> : null}
      </View>
    </View>
  </SafeAreaView>;
}

function AuthScreen({ email, setEmail, busy, onSubmit, compact }: { email: string; setEmail: (v: string) => void; busy: boolean; onSubmit: () => void; compact: boolean }) {
  return <SafeAreaView style={st.authRoot}>
    <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
    <View style={st.authAuraOne} /><View style={st.authAuraTwo} />
    <ScrollView contentContainerStyle={[st.authScroll, compact && st.authScrollCompact]} keyboardShouldPersistTaps="handled">
      <View style={st.authStory}>
        <Brand />
        <View style={st.signalPill}><View style={st.liveDot} /><Text style={st.signalText}>THE NEURAL CREATIVE WORKSPACE</Text></View>
        <Text style={[st.authDisplay, compact && st.authDisplayCompact]}>Collect sparks.{"\n"}<Text style={st.gradientWord}>Build worlds.</Text></Text>
        <Text style={st.authLead}>A private visual home for prompts, references and creative systems. Designed to keep every idea connected and ready to evolve.</Text>
        <View style={st.authFeatures}>
          <Feature icon="✦" title="Visual library" copy="An adaptive idea feed built for exploration." color={theme.violet2} />
          <Feature icon="⌁" title="Cloud mind" copy="One living workspace across web and Android." color={theme.cyan} />
          <Feature icon="◌" title="Creator network" copy="Publish only when an idea is ready." color={theme.green} />
        </View>
      </View>
      <View style={st.loginCard}>
        <View style={st.orbit}><View style={st.orbitCore}><Text style={st.orbitGlyph}>O</Text></View><View style={st.orbitNode} /></View>
        <Text style={st.loginKicker}>PRIVATE ACCESS</Text><Text style={st.loginTitle}>Enter your creative space</Text>
        <Text style={st.loginCopy}>No password. We will send a secure sign-in link directly to your inbox.</Text>
        <Text style={st.inputLabel}>EMAIL ADDRESS</Text>
        <View style={st.emailWrap}><Text style={st.emailIcon}>@</Text><TextInput value={email} onChangeText={setEmail} onSubmitEditing={onSubmit} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="creator@example.com" placeholderTextColor={theme.dim} style={st.emailInput} /></View>
        <Pressable disabled={busy} onPress={onSubmit} style={({ pressed }) => [st.authButton, pressed && st.pressed, busy && st.disabled]}><Text style={st.authButtonText}>{busy ? 'SENDING SECURE LINK…' : 'CONTINUE TO ORYN  →'}</Text></Pressable>
        <View style={st.secureRow}><Text style={st.secureIcon}>◇</Text><Text style={st.secureText}>Encrypted cloud sync · Private by default</Text></View>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function Brand() { return <View style={st.brand}><View style={st.brandMark}><Text style={st.brandGlyph}>O</Text></View><View><Text style={st.brandName}>ORYN CRAFT</Text><Text style={st.brandSub}>CREATIVE INTELLIGENCE</Text></View></View>; }

function Feature({ icon, title, copy, color }: { icon: string; title: string; copy: string; color: string }) {
  return <View style={st.feature}><View style={[st.featureIcon, { borderColor: color }]}><Text style={[st.featureGlyph, { color }]}>{icon}</Text></View><View style={st.featureCopy}><Text style={st.featureTitle}>{title}</Text><Text style={st.featureText}>{copy}</Text></View></View>;
}

function Sidebar({ tab, setTab, initials, onCreate, onSignOut }: { tab: Tab; setTab: (v: Tab) => void; initials: string; onCreate: () => void; onSignOut: () => void }) {
  return <View style={st.sidebar}>
    <Brand />
    <Pressable onPress={onCreate} style={({ pressed }) => [st.createSide, pressed && st.pressed]}><Text style={st.createPlus}>＋</Text><Text style={st.createSideText}>NEW CREATION</Text></Pressable>
    <Text style={st.sideLabel}>WORKSPACE</Text>
    <SideItem active={tab === 'library'} icon="⌘" label="My library" onPress={() => setTab('library')} />
    <SideItem active={tab === 'community'} icon="◎" label="Discover" onPress={() => setTab('community')} />
    <SideItem active={false} icon="◇" label="Collections" onPress={() => setTab('library')} />
    <SideItem active={false} icon="☆" label="Favourites" onPress={() => setTab('library')} />
    <View style={st.sideGrow} />
    <View style={st.neuralCard}><View style={st.neuralOrb}><Text style={st.neuralOrbText}>✦</Text></View><Text style={st.neuralTitle}>Cloud mind active</Text><Text style={st.neuralCopy}>Every saved thought is synced across your devices.</Text><View style={st.neuralStatus}><View style={st.liveDot} /><Text style={st.neuralStatusText}>ALL SYSTEMS NOMINAL</Text></View></View>
    <View style={st.userRow}><View style={st.avatar}><Text style={st.avatarText}>{initials}</Text></View><View style={st.userInfo}><Text style={st.userName}>Creative account</Text><Text style={st.userPlan}>ORYN CLOUD</Text></View><Pressable onPress={onSignOut} hitSlop={10}><Text style={st.logout}>↗</Text></Pressable></View>
  </View>;
}

function SideItem({ active, icon, label, onPress }: { active: boolean; icon: string; label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [st.sideItem, active && st.sideItemActive, pressed && st.pressed]}><Text style={[st.sideIcon, active && st.sideIconActive]}>{icon}</Text><Text style={[st.sideItemText, active && st.sideItemTextActive]}>{label}</Text>{active ? <View style={st.sidePulse} /> : null}</Pressable>;
}

function TopBar({ desktop, tab, initials, onCreate, onSignOut }: { desktop: boolean; tab: Tab; initials: string; onCreate: () => void; onSignOut: () => void }) {
  return <View style={st.topbar}>
    {!desktop ? <Brand /> : <View><Text style={st.topKicker}>ORYN / {tab.toUpperCase()}</Text><Text style={st.topTitle}>{tab === 'library' ? 'Creative command centre' : 'Creator signal'}</Text></View>}
    <View style={st.topActions}>
      {desktop ? <View style={st.syncBadge}><View style={st.liveDot} /><Text style={st.syncText}>CLOUD SYNCED</Text></View> : null}
      <Pressable onPress={onCreate} style={st.topCreate}><Text style={st.topCreateText}>{desktop ? '＋  CREATE' : '＋'}</Text></Pressable>
      <Pressable onPress={onSignOut} style={st.avatar}><Text style={st.avatarText}>{initials}</Text></Pressable>
    </View>
  </View>;
}

function DashboardHeader({ prompts, query, setQuery, filter, setFilter, onCreate, importing, onImport, compact }: { prompts: CloudPrompt[]; query: string; setQuery: (v: string) => void; filter: Filter; setFilter: (v: Filter) => void; onCreate: () => void; importing: boolean; onImport: () => void; compact: boolean }) {
  const drafts = prompts.filter(p => p.status === 'draft').length;
  const published = prompts.filter(p => p.status === 'published').length;
  const favourites = prompts.filter(p => p.is_favorite).length;
  return <>
    <View style={[st.hero, compact && st.heroCompact]}>
      <View style={st.heroAura} /><View style={st.heroText}>
        <View style={st.heroEyebrow}><Text style={st.heroEyebrowText}>YOUR LIVING IDEA GRAPH</Text></View>
        <Text style={[st.heroTitle, compact && st.heroTitleCompact]}>Make the invisible{"\n"}<Text style={st.heroAccent}>feel inevitable.</Text></Text>
        <Text style={st.heroCopy}>Capture, connect and publish the prompts behind your strongest creative work.</Text>
        <Pressable onPress={onCreate} style={st.heroButton}><Text style={st.heroButtonText}>START A NEW IDEA</Text><Text style={st.heroArrow}>↗</Text></Pressable>
      </View>
      {!compact ? <View style={st.heroVisual}><View style={st.graphRingOne} /><View style={st.graphRingTwo} /><View style={st.graphCore}><Text style={st.graphCoreText}>O</Text></View><View style={[st.graphNode, st.nodeOne]} /><View style={[st.graphNode, st.nodeTwo]} /><View style={[st.graphNode, st.nodeThree]} /><Text style={st.graphLabel}>NEURAL LIBRARY · LIVE</Text></View> : null}
    </View>
    <View style={st.metricGrid}>
      <Metric value={String(prompts.length).padStart(2, '0')} label="IDEAS CAPTURED" color={theme.cyan} icon="⌘" />
      <Metric value={String(drafts).padStart(2, '0')} label="PRIVATE DRAFTS" color={theme.violet2} icon="◇" />
      <Metric value={String(published).padStart(2, '0')} label="PUBLISHED" color={theme.green} icon="↗" />
      <Metric value={String(favourites).padStart(2, '0')} label="FAVOURITES" color={theme.coral} icon="☆" />
    </View>
    <View style={st.feedHeader}><View><Text style={st.sectionKicker}>VISUAL KNOWLEDGE BASE</Text><Text style={st.sectionTitle}>Your idea feed</Text></View>{Platform.OS !== 'web' ? <Pressable disabled={importing} onPress={onImport} style={st.importButton}><Text style={st.importText}>{importing ? 'IMPORTING…' : 'IMPORT OLD LIBRARY'}</Text></Pressable> : null}</View>
    <View style={st.searchRow}><View style={st.searchBox}><Text style={st.searchIcon}>⌕</Text><TextInput value={query} onChangeText={setQuery} placeholder="Search prompts, tags, collections…" placeholderTextColor={theme.dim} style={st.searchInput} /></View></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filters}>{(['all', 'draft', 'published', 'favorites'] as Filter[]).map(item => <Pressable key={item} onPress={() => setFilter(item)} style={[st.filterChip, filter === item && st.filterChipActive]}><Text style={[st.filterText, filter === item && st.filterTextActive]}>{item === 'all' ? 'ALL IDEAS' : item.toUpperCase()}</Text>{filter === item ? <View style={st.filterDot} /> : null}</Pressable>)}</ScrollView>
  </>;
}

function Metric({ value, label, color, icon }: { value: string; label: string; color: string; icon: string }) {
  return <View style={st.metric}><View style={st.metricTop}><Text style={[st.metricIcon, { color }]}>{icon}</Text><View style={[st.metricSignal, { backgroundColor: color }]} /></View><Text style={st.metricValue}>{value}</Text><Text style={st.metricLabel}>{label}</Text></View>;
}

function PromptCard({ item, publishing, onFavorite, onEdit, onDelete, onPublish }: { item: CloudPrompt; publishing: boolean; onFavorite: () => void; onEdit: () => void; onDelete: () => void; onPublish: () => void }) {
  const media = item.attachments.find(a => a.type === 'image' && (a.url || /^https?:/i.test(a.path)));
  const imageUrl = media?.url || (media && /^https?:/i.test(media.path) ? media.path : undefined);
  const accent = categoryColor(item.category);
  const cleanTags = item.tags.filter(tag => !tag.startsWith('legacy-import:')).slice(0, 3);
  return <View style={st.promptCard}>
    {imageUrl ? <View style={st.cardImageWrap}><Image source={{ uri: imageUrl }} style={[st.cardImage, { height: item.prompt_body.length % 2 === 0 ? 210 : 270 }]} resizeMode="cover" /><View style={st.imageShade} /><View style={st.mediaBadge}><Text style={st.mediaBadgeText}>VISUAL REFERENCE</Text></View></View> : <View style={[st.cardArt, { backgroundColor: accent + '18' }]}><View style={[st.cardArtOrb, { borderColor: accent }]}><Text style={[st.cardArtGlyph, { color: accent }]}>{categoryGlyph(item.category)}</Text></View><View style={[st.artLine, { backgroundColor: accent }]} /><Text style={[st.cardArtLabel, { color: accent }]}>{item.category.toUpperCase()} SIGNAL</Text></View>}
    <View style={st.cardContent}>
      <View style={st.cardMetaRow}><View style={[st.categoryPill, { backgroundColor: accent + '18', borderColor: accent + '55' }]}><View style={[st.categoryDot, { backgroundColor: accent }]} /><Text style={[st.categoryText, { color: accent }]}>{item.category.toUpperCase()}</Text></View><Pressable onPress={onFavorite} hitSlop={10}><Text style={[st.star, item.is_favorite && st.starActive]}>{item.is_favorite ? '★' : '☆'}</Text></Pressable></View>
      <Text style={st.cardTitle}>{item.title}</Text><Text style={st.cardBody} numberOfLines={item.attachments.length ? 5 : 8}>{item.prompt_body}</Text>
      {item.collection ? <View style={st.collection}><Text style={st.collectionIcon}>◇</Text><Text style={st.collectionText}>{item.collection}</Text></View> : null}
      {cleanTags.length ? <View style={st.tagRow}>{cleanTags.map(tag => <Text key={tag} style={st.tag}>#{tag}</Text>)}</View> : null}
      <View style={st.cardFooter}><View><Text style={st.cardStatus}>{item.status === 'published' ? 'LIVE SIGNAL' : 'PRIVATE DRAFT'}</Text><Text style={st.cardTime}>{relativeTime(item.updated_at)}</Text></View><View style={st.cardActions}><Pressable onPress={onEdit} style={st.miniButton}><Text style={st.miniButtonText}>EDIT</Text></Pressable>{item.status !== 'published' ? <Pressable disabled={publishing} onPress={onPublish} style={st.publishButton}><Text style={st.publishButtonText}>{publishing ? '…' : '↗'}</Text></Pressable> : <View style={st.liveButton}><View style={st.liveDot} /></View>}</View></View>
      <Pressable onPress={onDelete} style={st.deleteLink}><Text style={st.deleteText}>REMOVE FROM CLOUD</Text></Pressable>
    </View>
  </View>;
}

function Editor(props: { editing: CloudPrompt | null; title: string; setTitle: (v: string) => void; body: string; setBody: (v: string) => void; category: string; setCategory: (v: string) => void; tags: string; setTags: (v: string) => void; negative: string; setNegative: (v: string) => void; collection: string; setCollection: (v: string) => void; attachments: CloudAttachment[]; setAttachments: React.Dispatch<React.SetStateAction<CloudAttachment[]>>; uploading: boolean; saving: boolean; onMedia: () => void; onFile: () => void; onSave: () => void; onClose: () => void }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.editorShell}>
    <ScrollView contentContainerStyle={st.editorScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={st.editorHeader}><View><Text style={st.sectionKicker}>CREATION STUDIO</Text><Text style={st.editorTitle}>{props.editing ? 'Refine your idea' : 'Start with a spark'}</Text><Text style={st.editorLead}>Shape the thought now. Add structure when it becomes useful.</Text></View><Pressable onPress={props.onClose} style={st.closeButton}><Text style={st.closeText}>×</Text></Pressable></View>
      <View style={st.editorGrid}>
        <View style={st.editorMain}>
          <Field label="TITLE" hint="Give the idea a memorable name"><TextInput value={props.title} onChangeText={props.setTitle} placeholder="e.g. Cinematic product world" placeholderTextColor={theme.dim} style={st.fieldInput} /></Field>
          <Field label="CORE PROMPT" hint={`${props.body.length} characters`}><TextInput multiline value={props.body} onChangeText={props.setBody} textAlignVertical="top" placeholder="Describe the world, logic, style or outcome you want to create…" placeholderTextColor={theme.dim} style={[st.fieldInput, st.promptInput]} /></Field>
          <Field label="AVOID / NEGATIVE PROMPT" hint="Optional"><TextInput multiline value={props.negative} onChangeText={props.setNegative} textAlignVertical="top" placeholder="Elements, styles or outcomes to exclude…" placeholderTextColor={theme.dim} style={[st.fieldInput, st.negativeInput]} /></Field>
        </View>
        <View style={st.editorAside}>
          <View style={st.asidePanel}><Text style={st.asideNumber}>01</Text><Field label="SIGNAL TYPE" hint="Choose one"><View style={st.categoryGrid}>{categories.map(item => <Pressable key={item} onPress={() => props.setCategory(item)} style={[st.categoryChoice, props.category === item && st.categoryChoiceActive]}><Text style={[st.categoryChoiceText, props.category === item && st.categoryChoiceTextActive]}>{item}</Text></Pressable>)}</View></Field></View>
          <View style={st.asidePanel}><Text style={st.asideNumber}>02</Text><Field label="COLLECTION" hint="Optional"><TextInput value={props.collection} onChangeText={props.setCollection} placeholder="Project name" placeholderTextColor={theme.dim} style={st.fieldInput} /></Field><Field label="TAGS" hint="Comma separated"><TextInput value={props.tags} onChangeText={props.setTags} placeholder="editorial, future, product" placeholderTextColor={theme.dim} style={st.fieldInput} /></Field></View>
          <View style={st.asidePanel}><Text style={st.asideNumber}>03</Text><View style={st.fieldHeading}><Text style={st.inputLabel}>REFERENCES</Text><Text style={st.fieldHint}>{props.attachments.length} ATTACHED</Text></View><View style={st.uploadRow}><Pressable disabled={props.uploading} onPress={props.onMedia} style={st.uploadButton}><Text style={st.uploadIcon}>▧</Text><Text style={st.uploadText}>MEDIA</Text></Pressable><Pressable disabled={props.uploading} onPress={props.onFile} style={st.uploadButton}><Text style={st.uploadIcon}>◇</Text><Text style={st.uploadText}>FILE</Text></Pressable></View>{props.uploading ? <ActivityIndicator color={theme.cyan} style={{ marginVertical: 12 }} /> : null}{props.attachments.map((item, index) => <View key={`${item.path}-${index}`} style={st.attachment}><Text numberOfLines={1} style={st.attachmentName}>{item.name || 'Cloud reference'}</Text><Pressable onPress={() => props.setAttachments(current => current.filter((_, i) => i !== index))}><Text style={st.attachmentRemove}>×</Text></Pressable></View>)}</View>
        </View>
      </View>
      <View style={st.editorFooter}><View><Text style={st.editorPrivacy}>PRIVATE BY DEFAULT</Text><Text style={st.editorPrivacyCopy}>Publishing remains a separate action.</Text></View><View style={st.editorFooterActions}><Pressable onPress={props.onClose} style={st.cancelButton}><Text style={st.cancelText}>CANCEL</Text></Pressable><Pressable disabled={props.saving || props.uploading} onPress={props.onSave} style={[st.saveButton, (props.saving || props.uploading) && st.disabled]}><Text style={st.saveButtonText}>{props.saving ? 'SYNCING…' : 'SAVE TO CLOUD  →'}</Text></Pressable></View></View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) { return <View style={st.field}><View style={st.fieldHeading}><Text style={st.inputLabel}>{label}</Text><Text style={st.fieldHint}>{hint}</Text></View>{children}</View>; }

function EmptyState({ query, onCreate }: { query: string; onCreate: () => void }) { return <View style={st.empty}><View style={st.emptyOrbit}><Text style={st.emptyGlyph}>✦</Text></View><Text style={st.emptyTitle}>{query ? 'No matching signals' : 'Your first idea starts here'}</Text><Text style={st.emptyCopy}>{query ? 'Try a broader phrase or change the active filter.' : 'Capture a prompt, reference or creative system. ORYN will keep it private and synced.'}</Text>{!query ? <Pressable onPress={onCreate} style={st.heroButton}><Text style={st.heroButtonText}>CREATE FIRST IDEA</Text><Text style={st.heroArrow}>↗</Text></Pressable> : null}</View>; }

function BottomNav({ tab, setTab, onCreate }: { tab: Tab; setTab: (v: Tab) => void; onCreate: () => void }) { return <View style={st.bottomNav}><Pressable onPress={() => setTab('library')} style={st.bottomItem}><Text style={[st.bottomIcon, tab === 'library' && st.bottomIconActive]}>⌘</Text><Text style={[st.bottomLabel, tab === 'library' && st.bottomLabelActive]}>LIBRARY</Text></Pressable><Pressable onPress={onCreate} style={st.bottomCreate}><Text style={st.bottomCreateText}>＋</Text></Pressable><Pressable onPress={() => setTab('community')} style={st.bottomItem}><Text style={[st.bottomIcon, tab === 'community' && st.bottomIconActive]}>◎</Text><Text style={[st.bottomLabel, tab === 'community' && st.bottomLabelActive]}>DISCOVER</Text></Pressable></View>; }

function categoryColor(category: string) { const colors: Record<string, string> = { AI: theme.violet2, Coding: theme.cyan, Business: theme.yellow, Images: theme.coral, Videos: '#FF9B72', Writing: '#A8B8FF', Marketing: '#FF88CD', Study: theme.green, Productivity: '#78F0D0', Other: '#C2C2CC' }; return colors[category] || colors.Other; }
function categoryGlyph(category: string) { const glyphs: Record<string, string> = { AI: '✦', Coding: '</>', Business: '↗', Images: '◫', Videos: '▶', Writing: 'Aa', Marketing: '◎', Study: '◇', Productivity: '⌘', Other: '○' }; return glyphs[category] || '○'; }
function relativeTime(value: string) { const then = new Date(value).getTime(); const diff = Math.max(0, Date.now() - then); const minutes = Math.floor(diff / 60000); if (minutes < 1) return 'UPDATED NOW'; if (minutes < 60) return `UPDATED ${minutes}M AGO`; const hours = Math.floor(minutes / 60); if (hours < 24) return `UPDATED ${hours}H AGO`; return `UPDATED ${Math.floor(hours / 24)}D AGO`; }

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg }, shell: { flex: 1, flexDirection: 'row' }, main: { flex: 1, minWidth: 0, backgroundColor: theme.bg }, scroll: { flex: 1 }, scrollContent: { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 120, maxWidth: 1700, width: '100%', alignSelf: 'center' }, community: { flex: 1, padding: 10 },
  authRoot: { flex: 1, backgroundColor: theme.bg, overflow: 'hidden' }, authAuraOne: { position: 'absolute', width: 620, height: 620, borderRadius: 620, backgroundColor: '#5928B8', opacity: 0.17, top: -260, right: -180 }, authAuraTwo: { position: 'absolute', width: 480, height: 480, borderRadius: 480, backgroundColor: '#087C8E', opacity: 0.10, bottom: -250, left: -120 }, authScroll: { flexGrow: 1, minHeight: 700, padding: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 70 }, authScrollCompact: { flexDirection: 'column', padding: 24, gap: 38 }, authStory: { flex: 1, maxWidth: 680, minWidth: 0 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 }, brandMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.text, alignItems: 'center', justifyContent: 'center' }, brandGlyph: { color: theme.bg, fontSize: 24, fontWeight: '900' }, brandName: { color: theme.text, fontSize: 14, fontWeight: '900', letterSpacing: 1.8 }, brandSub: { color: theme.dim, fontSize: 7, fontWeight: '800', letterSpacing: 1.8, marginTop: 4 }, signalPill: { alignSelf: 'flex-start', marginTop: 72, borderWidth: 1, borderColor: theme.line, backgroundColor: '#111116CC', borderRadius: 30, paddingHorizontal: 13, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 9 }, liveDot: { width: 7, height: 7, borderRadius: 10, backgroundColor: theme.green }, signalText: { color: theme.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.5 }, authDisplay: { color: theme.text, fontSize: 68, lineHeight: 73, letterSpacing: -3.2, fontWeight: '900', marginTop: 24 }, authDisplayCompact: { fontSize: 45, lineHeight: 50, letterSpacing: -2 }, gradientWord: { color: theme.violet2 }, authLead: { color: theme.muted, fontSize: 15, lineHeight: 25, maxWidth: 570, marginTop: 22 }, authFeatures: { marginTop: 36, gap: 15 }, feature: { flexDirection: 'row', alignItems: 'center', gap: 14 }, featureIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }, featureGlyph: { fontSize: 17, fontWeight: '900' }, featureCopy: { flex: 1 }, featureTitle: { color: theme.text, fontSize: 12, fontWeight: '900' }, featureText: { color: theme.dim, fontSize: 10, marginTop: 4 },
  loginCard: { width: '100%', maxWidth: 440, backgroundColor: '#111116E8', borderWidth: 1, borderColor: theme.line, borderRadius: 28, padding: 30, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 40, shadowOffset: { width: 0, height: 24 }, elevation: 18 }, orbit: { width: 78, height: 78, borderRadius: 50, borderWidth: 1, borderColor: '#46366B', alignItems: 'center', justifyContent: 'center', marginBottom: 26 }, orbitCore: { width: 48, height: 48, borderRadius: 30, backgroundColor: theme.violet, alignItems: 'center', justifyContent: 'center' }, orbitGlyph: { color: '#FFF', fontSize: 25, fontWeight: '900' }, orbitNode: { position: 'absolute', width: 10, height: 10, borderRadius: 10, backgroundColor: theme.cyan, top: 4, right: 8 }, loginKicker: { color: theme.cyan, fontSize: 8, fontWeight: '900', letterSpacing: 2 }, loginTitle: { color: theme.text, fontSize: 28, fontWeight: '900', letterSpacing: -0.8, marginTop: 10 }, loginCopy: { color: theme.muted, fontSize: 12, lineHeight: 20, marginTop: 10, marginBottom: 26 }, inputLabel: { color: theme.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.4 }, emailWrap: { marginTop: 9, height: 54, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.soft, borderRadius: 15, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 }, emailIcon: { color: theme.violet2, fontSize: 14, fontWeight: '900', marginRight: 10 }, emailInput: { flex: 1, height: '100%', color: theme.text, fontSize: 12, outlineStyle: 'none' } as any, authButton: { height: 54, borderRadius: 15, backgroundColor: theme.violet, alignItems: 'center', justifyContent: 'center', marginTop: 14 }, authButtonText: { color: '#FFF', fontSize: 10, fontWeight: '900', letterSpacing: 1 }, secureRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 20 }, secureIcon: { color: theme.green, fontSize: 12 }, secureText: { color: theme.dim, fontSize: 9 }, pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.5 },
  sidebar: { width: 244, backgroundColor: theme.surface, borderRightWidth: 1, borderColor: theme.line, padding: 20, paddingTop: 24 }, createSide: { height: 48, borderRadius: 14, backgroundColor: theme.violet, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 30, marginBottom: 34 }, createPlus: { color: '#FFF', fontSize: 17, fontWeight: '700' }, createSideText: { color: '#FFF', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 }, sideLabel: { color: theme.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.8, marginBottom: 11, marginLeft: 10 }, sideItem: { height: 46, borderRadius: 13, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 5, position: 'relative' }, sideItemActive: { backgroundColor: theme.soft }, sideIcon: { width: 22, textAlign: 'center', color: theme.dim, fontSize: 17 }, sideIconActive: { color: theme.cyan }, sideItemText: { color: theme.muted, fontSize: 10, fontWeight: '700' }, sideItemTextActive: { color: theme.text, fontWeight: '900' }, sidePulse: { position: 'absolute', right: 11, width: 6, height: 6, borderRadius: 8, backgroundColor: theme.cyan }, sideGrow: { flex: 1 }, neuralCard: { borderWidth: 1, borderColor: theme.line, borderRadius: 18, padding: 15, backgroundColor: theme.raised, marginBottom: 18 }, neuralOrb: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#8B5CF622', alignItems: 'center', justifyContent: 'center' }, neuralOrbText: { color: theme.violet2, fontSize: 16 }, neuralTitle: { color: theme.text, fontSize: 10, fontWeight: '900', marginTop: 12 }, neuralCopy: { color: theme.dim, fontSize: 9, lineHeight: 15, marginTop: 5 }, neuralStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13 }, neuralStatusText: { color: theme.green, fontSize: 6, fontWeight: '900', letterSpacing: 1 }, userRow: { borderTopWidth: 1, borderColor: theme.line, paddingTop: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }, avatar: { width: 36, height: 36, borderRadius: 13, backgroundColor: '#2A213C', borderWidth: 1, borderColor: '#4B3A69', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: theme.violet2, fontSize: 11, fontWeight: '900' }, userInfo: { flex: 1 }, userName: { color: theme.text, fontSize: 9, fontWeight: '800' }, userPlan: { color: theme.dim, fontSize: 6, letterSpacing: 1.2, marginTop: 4 }, logout: { color: theme.dim, fontSize: 16 },
  topbar: { height: 76, borderBottomWidth: 1, borderColor: theme.line, backgroundColor: '#0B0B0ECC', paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topKicker: { color: theme.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.5 }, topTitle: { color: theme.text, fontSize: 15, fontWeight: '900', marginTop: 5 }, topActions: { flexDirection: 'row', alignItems: 'center', gap: 11 }, syncBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: theme.line, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 }, syncText: { color: theme.muted, fontSize: 7, fontWeight: '900', letterSpacing: 1.1 }, topCreate: { height: 36, minWidth: 36, borderRadius: 12, backgroundColor: theme.text, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' }, topCreateText: { color: theme.bg, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  hero: { minHeight: 315, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, borderRadius: 26, padding: 34, overflow: 'hidden', flexDirection: 'row', alignItems: 'center' }, heroCompact: { minHeight: 340, padding: 24 }, heroAura: { position: 'absolute', width: 500, height: 500, borderRadius: 500, backgroundColor: '#5124A5', opacity: 0.2, right: -160, top: -220 }, heroText: { flex: 1, zIndex: 2 }, heroEyebrow: { alignSelf: 'flex-start', borderWidth: 1, borderColor: '#4B3A69', backgroundColor: '#8B5CF616', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7 }, heroEyebrowText: { color: theme.violet2, fontSize: 7, fontWeight: '900', letterSpacing: 1.5 }, heroTitle: { color: theme.text, fontSize: 45, lineHeight: 49, letterSpacing: -2.2, fontWeight: '900', marginTop: 17 }, heroTitleCompact: { fontSize: 34, lineHeight: 38, letterSpacing: -1.5 }, heroAccent: { color: theme.cyan }, heroCopy: { color: theme.muted, fontSize: 12, lineHeight: 20, maxWidth: 470, marginTop: 14 }, heroButton: { alignSelf: 'flex-start', height: 46, borderRadius: 14, backgroundColor: theme.text, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 22 }, heroButtonText: { color: theme.bg, fontSize: 8, fontWeight: '900', letterSpacing: 1.1 }, heroArrow: { color: theme.violet, fontSize: 15, fontWeight: '900' }, heroVisual: { width: 330, height: 250, alignItems: 'center', justifyContent: 'center' }, graphRingOne: { position: 'absolute', width: 230, height: 230, borderRadius: 130, borderWidth: 1, borderColor: '#4C3B69' }, graphRingTwo: { position: 'absolute', width: 155, height: 155, borderRadius: 100, borderWidth: 1, borderColor: '#31555D' }, graphCore: { width: 88, height: 88, borderRadius: 50, backgroundColor: theme.violet, alignItems: 'center', justifyContent: 'center', shadowColor: theme.violet, shadowOpacity: 0.55, shadowRadius: 28, elevation: 14 }, graphCoreText: { color: '#FFF', fontSize: 40, fontWeight: '900' }, graphNode: { position: 'absolute', width: 14, height: 14, borderRadius: 14, backgroundColor: theme.cyan, borderWidth: 3, borderColor: theme.surface }, nodeOne: { top: 22, right: 65 }, nodeTwo: { bottom: 36, left: 58, backgroundColor: theme.coral }, nodeThree: { top: 92, left: 38, backgroundColor: theme.green }, graphLabel: { position: 'absolute', bottom: 0, color: theme.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.5 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 11 }, metric: { flex: 1, minWidth: 145, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, borderRadius: 18, padding: 17 }, metricTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, metricIcon: { fontSize: 17 }, metricSignal: { width: 6, height: 6, borderRadius: 8 }, metricValue: { color: theme.text, fontSize: 27, fontWeight: '900', letterSpacing: -1, marginTop: 15 }, metricLabel: { color: theme.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1.2, marginTop: 5 }, feedHeader: { marginTop: 38, marginBottom: 17, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }, sectionKicker: { color: theme.violet2, fontSize: 7, fontWeight: '900', letterSpacing: 1.8 }, sectionTitle: { color: theme.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.7, marginTop: 7 }, importButton: { borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 }, importText: { color: theme.muted, fontSize: 7, fontWeight: '900', letterSpacing: 1 }, searchRow: { flexDirection: 'row', gap: 10 }, searchBox: { flex: 1, height: 50, borderRadius: 15, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center' }, searchIcon: { color: theme.cyan, fontSize: 20, marginRight: 11 }, searchInput: { flex: 1, height: '100%', color: theme.text, fontSize: 11, outlineStyle: 'none' } as any, filters: { gap: 8, paddingVertical: 13 }, filterChip: { height: 35, borderRadius: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface, flexDirection: 'row', alignItems: 'center', gap: 8 }, filterChipActive: { borderColor: '#64479A', backgroundColor: '#251B36' }, filterText: { color: theme.dim, fontSize: 7, fontWeight: '900', letterSpacing: 1 }, filterTextActive: { color: theme.violet2 }, filterDot: { width: 5, height: 5, borderRadius: 6, backgroundColor: theme.violet2 },
  loading: { minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 14 }, loadingText: { color: theme.dim, fontSize: 9, fontWeight: '800', letterSpacing: 1 }, masonry: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 }, masonryColumn: { flex: 1, gap: 12, minWidth: 0 }, promptCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, borderRadius: 22, overflow: 'hidden' }, cardImageWrap: { position: 'relative' }, cardImage: { width: '100%', backgroundColor: theme.raised }, imageShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70, backgroundColor: '#00000044' }, mediaBadge: { position: 'absolute', left: 12, bottom: 12, borderRadius: 12, backgroundColor: '#08080BCC', borderWidth: 1, borderColor: '#FFFFFF33', paddingHorizontal: 9, paddingVertical: 6 }, mediaBadgeText: { color: '#FFF', fontSize: 6, fontWeight: '900', letterSpacing: 1.1 }, cardArt: { height: 145, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, cardArtOrb: { width: 62, height: 62, borderRadius: 35, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0A0E99' }, cardArtGlyph: { fontSize: 19, fontWeight: '900' }, artLine: { position: 'absolute', width: 120, height: 1, opacity: 0.35, transform: [{ rotate: '-28deg' }] }, cardArtLabel: { position: 'absolute', bottom: 13, fontSize: 6, fontWeight: '900', letterSpacing: 1.6 }, cardContent: { padding: 17 }, cardMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, categoryPill: { borderRadius: 13, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }, categoryDot: { width: 5, height: 5, borderRadius: 6 }, categoryText: { fontSize: 6, fontWeight: '900', letterSpacing: 1.1 }, star: { color: theme.dim, fontSize: 19 }, starActive: { color: theme.yellow }, cardTitle: { color: theme.text, fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: -0.35, marginTop: 14 }, cardBody: { color: theme.muted, fontSize: 10, lineHeight: 17, marginTop: 8 }, collection: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13, borderLeftWidth: 2, borderColor: theme.violet, paddingLeft: 9 }, collectionIcon: { color: theme.violet2, fontSize: 11 }, collectionText: { color: theme.muted, fontSize: 8, fontWeight: '800' }, tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 13 }, tag: { color: theme.dim, fontSize: 8, backgroundColor: theme.raised, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 5 }, cardFooter: { borderTopWidth: 1, borderColor: theme.line, marginTop: 15, paddingTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, cardStatus: { color: theme.muted, fontSize: 6, fontWeight: '900', letterSpacing: 1.1 }, cardTime: { color: theme.dim, fontSize: 6, marginTop: 4 }, cardActions: { flexDirection: 'row', alignItems: 'center', gap: 7 }, miniButton: { borderWidth: 1, borderColor: theme.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }, miniButtonText: { color: theme.muted, fontSize: 6, fontWeight: '900', letterSpacing: 1 }, publishButton: { width: 31, height: 31, borderRadius: 10, backgroundColor: theme.text, alignItems: 'center', justifyContent: 'center' }, publishButtonText: { color: theme.bg, fontSize: 14, fontWeight: '900' }, liveButton: { width: 31, height: 31, borderRadius: 10, backgroundColor: '#B8F36B18', borderWidth: 1, borderColor: '#B8F36B44', alignItems: 'center', justifyContent: 'center' }, deleteLink: { alignSelf: 'flex-start', marginTop: 12 }, deleteText: { color: '#6E5360', fontSize: 6, fontWeight: '900', letterSpacing: 1 }, feedEnd: { flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 38 }, feedLine: { height: 1, backgroundColor: theme.line, flex: 1 }, feedEndText: { color: theme.dim, fontSize: 6, fontWeight: '900', letterSpacing: 1.5 },
  editorShell: { flex: 1 }, editorScroll: { padding: 24, paddingBottom: 100, maxWidth: 1400, width: '100%', alignSelf: 'center' }, editorHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }, editorTitle: { color: theme.text, fontSize: 31, fontWeight: '900', letterSpacing: -1, marginTop: 8 }, editorLead: { color: theme.muted, fontSize: 11, marginTop: 8 }, closeButton: { width: 40, height: 40, borderRadius: 13, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }, closeText: { color: theme.muted, fontSize: 23, lineHeight: 25 }, editorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }, editorMain: { flex: 2, minWidth: 300, borderWidth: 1, borderColor: theme.line, borderRadius: 22, backgroundColor: theme.surface, padding: 20 }, editorAside: { flex: 1, minWidth: 290, gap: 12 }, asidePanel: { borderWidth: 1, borderColor: theme.line, borderRadius: 20, backgroundColor: theme.surface, padding: 17, position: 'relative', overflow: 'hidden' }, asideNumber: { position: 'absolute', right: 13, top: 8, color: '#FFFFFF08', fontSize: 50, fontWeight: '900' }, field: { marginBottom: 20 }, fieldHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }, fieldHint: { color: theme.dim, fontSize: 7, fontWeight: '700' }, fieldInput: { minHeight: 50, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.raised, borderRadius: 14, paddingHorizontal: 14, color: theme.text, fontSize: 11, outlineStyle: 'none' } as any, promptInput: { minHeight: 250, paddingTop: 15, lineHeight: 19 }, negativeInput: { minHeight: 100, paddingTop: 14 }, categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, categoryChoice: { borderWidth: 1, borderColor: theme.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: theme.raised }, categoryChoiceActive: { borderColor: theme.violet, backgroundColor: '#2A1E40' }, categoryChoiceText: { color: theme.dim, fontSize: 8, fontWeight: '800' }, categoryChoiceTextActive: { color: theme.violet2 }, uploadRow: { flexDirection: 'row', gap: 8 }, uploadButton: { flex: 1, minHeight: 67, borderWidth: 1, borderStyle: 'dashed', borderColor: '#454552', borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 5 }, uploadIcon: { color: theme.cyan, fontSize: 16 }, uploadText: { color: theme.muted, fontSize: 7, fontWeight: '900', letterSpacing: 1 }, attachment: { height: 38, borderRadius: 11, backgroundColor: theme.raised, marginTop: 7, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, attachmentName: { color: theme.muted, fontSize: 8, flex: 1 }, attachmentRemove: { color: theme.coral, fontSize: 16, paddingLeft: 10 }, editorFooter: { marginTop: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface, borderRadius: 20, padding: 17, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }, editorPrivacy: { color: theme.green, fontSize: 7, fontWeight: '900', letterSpacing: 1.3 }, editorPrivacyCopy: { color: theme.dim, fontSize: 8, marginTop: 4 }, editorFooterActions: { flexDirection: 'row', gap: 9 }, cancelButton: { height: 43, borderRadius: 13, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }, cancelText: { color: theme.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1 }, saveButton: { height: 43, borderRadius: 13, backgroundColor: theme.violet, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' }, saveButtonText: { color: '#FFF', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  empty: { minHeight: 330, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.line, borderRadius: 24, alignItems: 'center', justifyContent: 'center', padding: 30 }, emptyOrbit: { width: 70, height: 70, borderRadius: 40, borderWidth: 1, borderColor: '#4B3A69', alignItems: 'center', justifyContent: 'center' }, emptyGlyph: { color: theme.violet2, fontSize: 24 }, emptyTitle: { color: theme.text, fontSize: 20, fontWeight: '900', marginTop: 18 }, emptyCopy: { color: theme.muted, fontSize: 10, lineHeight: 17, textAlign: 'center', maxWidth: 390, marginTop: 8 }, bottomNav: { position: 'absolute', left: 16, right: 16, bottom: 12, height: 66, borderRadius: 21, backgroundColor: '#15151BEF', borderWidth: 1, borderColor: theme.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, elevation: 15 }, bottomItem: { width: 86, alignItems: 'center', gap: 3 }, bottomIcon: { color: theme.dim, fontSize: 17 }, bottomIconActive: { color: theme.cyan }, bottomLabel: { color: theme.dim, fontSize: 6, fontWeight: '900', letterSpacing: 1 }, bottomLabelActive: { color: theme.text }, bottomCreate: { width: 46, height: 46, borderRadius: 16, backgroundColor: theme.violet, alignItems: 'center', justifyContent: 'center' }, bottomCreateText: { color: '#FFF', fontSize: 24 },
});
