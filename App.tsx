import React, { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SQLite from 'expo-sqlite';
import * as Clipboard from 'expo-clipboard';

type Prompt = { id: number; title: string; body: string; category: string; favorite: number; created_at: string };
const categories = ['All', 'Coding', 'AI', 'Business', 'Images', 'Videos', 'Writing'];
const palette = { bg:'#090B12', panel:'#121522', panel2:'#191E2E', line:'#252B3D', text:'#F4F5FA', muted:'#8D94AA', accent:'#9B82FF', accent2:'#6D5CE7', green:'#67DDB0' };

export default function App() {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [modal, setModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [newCategory, setNewCategory] = useState('AI');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const database = await SQLite.openDatabaseAsync('adnan-prompts.db');
        await database.execAsync(`PRAGMA journal_mode = WAL;
          CREATE TABLE IF NOT EXISTS prompts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'AI', favorite INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
        const count = await database.getFirstAsync<{count:number}>('SELECT COUNT(*) as count FROM prompts');
        if (!count?.count) {
          await database.runAsync('INSERT INTO prompts (title, body, category) VALUES (?, ?, ?)', 'Expert coding assistant', 'Act as a senior software engineer. Explain your approach, write clean maintainable code, and include tests.\n\nTask: {{task}}', 'Coding');
          await database.runAsync('INSERT INTO prompts (title, body, category) VALUES (?, ?, ?)', 'Deep research analyst', 'Research {{topic}} in depth. Separate verified facts from assumptions, cite reliable sources, and finish with actionable insights.', 'AI');
          await database.runAsync('INSERT INTO prompts (title, body, category) VALUES (?, ?, ?)', 'Business idea validator', 'Evaluate this business idea: {{idea}}. Analyze customer pain, market, competitors, risks, pricing, and a low-cost validation plan.', 'Business');
        }
        if (alive) { setDb(database); const rows = await database.getAllAsync<Prompt>('SELECT * FROM prompts ORDER BY id DESC'); setPrompts(rows); }
      } catch (e) { Alert.alert('Storage error', 'Could not initialize local prompt storage. Please restart the app.'); }
    })();
    return () => { alive = false; };
  }, []);

  const filtered = useMemo(() => prompts.filter(p =>
    (!favoritesOnly || p.favorite === 1) &&
    (category === 'All' || p.category === category) &&
    (p.title.toLowerCase().includes(query.toLowerCase()) || p.body.toLowerCase().includes(query.toLowerCase()))
  ), [prompts, query, category, favoritesOnly]);

  async function refresh() { if (db) setPrompts(await db.getAllAsync<Prompt>('SELECT * FROM prompts ORDER BY id DESC')); }
  async function savePrompt() {
    if (!title.trim() || !body.trim() || !db) { Alert.alert('Missing details', 'Add a title and prompt text first.'); return; }
    await db.runAsync('INSERT INTO prompts (title, body, category) VALUES (?, ?, ?)', title.trim(), body.trim(), newCategory);
    setTitle(''); setBody(''); setModal(false); await refresh();
  }
  async function toggleFavorite(item: Prompt) { if (!db) return; await db.runAsync('UPDATE prompts SET favorite = ? WHERE id = ?', item.favorite ? 0 : 1, item.id); await refresh(); }
  async function copyPrompt(item: Prompt) { await Clipboard.setStringAsync(item.body); Alert.alert('Copied', 'Prompt copied to clipboard.'); }
  async function deletePrompt(item: Prompt) { Alert.alert('Delete prompt?', item.title, [{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:async()=>{await db?.runAsync('DELETE FROM prompts WHERE id = ?',item.id); await refresh();}}]); }

  return <View style={s.screen}>
    <StatusBar barStyle="light-content" backgroundColor={palette.bg}/>
    <View style={s.header}>
      <View><Text style={s.eyebrow}>ADNAN'S WORKSPACE</Text><Text style={s.heading}>Prompt <Text style={{color:palette.accent}}>Library</Text></Text></View>
      <Pressable style={s.avatar} onPress={()=>Alert.alert('Your library','Stored privately on this device. Works offline.') }><Text style={s.avatarText}>A</Text></Pressable>
    </View>
    <View style={s.hero}>
      <View style={s.heroTop}><View style={s.sparkle}><Text style={{fontSize:19}}>✦</Text></View><Text style={s.heroTag}>YOUR AI TOOLKIT</Text></View>
      <Text style={s.heroTitle}>Great prompts.{ '\n' }Better results.</Text>
      <Text style={s.heroSub}>Your best ideas, organized and ready to use.</Text>
      <View style={s.stats}><View><Text style={s.statNum}>{prompts.length}</Text><Text style={s.statLabel}>PROMPTS</Text></View><View style={s.statDivider}/><View><Text style={s.statNum}>{prompts.filter(p=>p.favorite).length}</Text><Text style={s.statLabel}>FAVOURITES</Text></View><View style={s.offline}><View style={s.dot}/><Text style={s.offlineText}>ON DEVICE</Text></View></View>
    </View>
    <View style={s.search}><Text style={s.searchIcon}>⌕</Text><TextInput value={query} onChangeText={setQuery} placeholder="Search your prompts..." placeholderTextColor={palette.muted} style={s.searchInput}/><Text style={s.searchHint}>⌘</Text></View>
    <View style={s.sectionHead}><Text style={s.sectionTitle}>Your collection</Text><Pressable onPress={()=>setFavoritesOnly(!favoritesOnly)}><Text style={[s.filterText, favoritesOnly&&{color:palette.accent}]}>{favoritesOnly?'★ Favourites':'☆ Favourites'}</Text></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chips} contentContainerStyle={{gap:8,paddingRight:20}}>
      {categories.map(c=><Pressable key={c} onPress={()=>setCategory(c)} style={[s.chip,category===c&&s.chipActive]}><Text style={[s.chipText,category===c&&s.chipTextActive]}>{c}</Text></Pressable>)}
    </ScrollView>
    <FlatList data={filtered} keyExtractor={i=>String(i.id)} contentContainerStyle={s.list} showsVerticalScrollIndicator={false} ListEmptyComponent={<View style={s.empty}><Text style={s.emptyIcon}>✧</Text><Text style={s.emptyTitle}>Nothing here yet</Text><Text style={s.emptyText}>Add a prompt to start building your collection.</Text></View>} renderItem={({item})=><View style={s.card}>
      <View style={s.cardHead}><View style={s.categoryPill}><Text style={s.categoryText}>{item.category}</Text></View><Pressable onPress={()=>toggleFavorite(item)} hitSlop={10}><Text style={s.star}>{item.favorite?'★':'☆'}</Text></Pressable></View>
      <Text style={s.cardTitle}>{item.title}</Text><Text style={s.cardBody} numberOfLines={3}>{item.body}</Text>
      <View style={s.cardFoot}><Pressable style={s.copyBtn} onPress={()=>copyPrompt(item)}><Text style={s.copyText}>▣  Copy prompt</Text></Pressable><Pressable onPress={()=>deletePrompt(item)} hitSlop={12}><Text style={s.more}>•••</Text></Pressable></View>
    </View>}/>

    <Pressable style={s.fab} onPress={()=>setModal(true)}><Text style={s.fabText}>＋</Text><Text style={s.fabLabel}>New prompt</Text></Pressable>
    <Modal visible={modal} animationType="slide" transparent onRequestClose={()=>setModal(false)}>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={s.modalWrap}><View style={s.modalCard}>
        <View style={s.modalHeader}><Text style={s.modalTitle}>Create a prompt</Text><Pressable onPress={()=>setModal(false)}><Text style={s.close}>✕</Text></Pressable></View>
        <Text style={s.fieldLabel}>PROMPT NAME</Text><TextInput value={title} onChangeText={setTitle} placeholder="e.g. Product launch strategist" placeholderTextColor={palette.muted} style={s.field}/>
        <Text style={s.fieldLabel}>CATEGORY</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7,marginBottom:16}}>{categories.slice(1).map(c=><Pressable key={c} onPress={()=>setNewCategory(c)} style={[s.chip,newCategory===c&&s.chipActive]}><Text style={[s.chipText,newCategory===c&&s.chipTextActive]}>{c}</Text></Pressable>)}</ScrollView>
        <Text style={s.fieldLabel}>PROMPT TEXT</Text><TextInput multiline value={body} onChangeText={setBody} placeholder="Write your prompt here..." placeholderTextColor={palette.muted} style={[s.field,s.textArea]} textAlignVertical="top"/>
        <Pressable style={s.saveBtn} onPress={savePrompt}><Text style={s.saveText}>Save to my library  →</Text></Pressable>
      </View></KeyboardAvoidingView>
    </Modal>
  </View>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:palette.bg,paddingTop:Platform.OS==='android'?StatusBar.currentHeight:48},
 header:{paddingHorizontal:22,paddingTop:13,paddingBottom:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 eyebrow:{color:palette.muted,fontSize:10,fontWeight:'800',letterSpacing:2},heading:{color:palette.text,fontSize:27,fontWeight:'800',letterSpacing:-1,marginTop:3},
 avatar:{width:39,height:39,borderRadius:14,backgroundColor:'#25213B',borderWidth:1,borderColor:'#45396E',alignItems:'center',justifyContent:'center'},avatarText:{color:'#C7B8FF',fontWeight:'800',fontSize:16},
 hero:{marginHorizontal:20,backgroundColor:'#19172B',borderRadius:23,padding:20,borderWidth:1,borderColor:'#343052',overflow:'hidden'},
 heroTop:{flexDirection:'row',alignItems:'center',gap:9},sparkle:{width:30,height:30,borderRadius:10,backgroundColor:'#30284D',alignItems:'center',justifyContent:'center'},heroTag:{fontSize:10,letterSpacing:1.8,color:'#B5A5FF',fontWeight:'800'},
 heroTitle:{fontSize:28,lineHeight:32,color:'#FFF',fontWeight:'800',letterSpacing:-.7,marginTop:13},heroSub:{fontSize:12,color:'#A9A5BE',marginTop:7},
 stats:{flexDirection:'row',alignItems:'center',marginTop:19,gap:18},statNum:{fontSize:20,color:'#FFF',fontWeight:'800'},statLabel:{fontSize:9,color:'#9993B5',letterSpacing:1.2,marginTop:2,fontWeight:'700'},statDivider:{width:1,height:30,backgroundColor:'#49425F'},offline:{marginLeft:'auto',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#202E34',paddingHorizontal:10,paddingVertical:7,borderRadius:20},dot:{width:6,height:6,borderRadius:4,backgroundColor:palette.green},offlineText:{fontSize:9,color:palette.green,fontWeight:'800',letterSpacing:.8},
 search:{height:49,marginHorizontal:20,marginTop:19,backgroundColor:palette.panel,borderRadius:15,borderWidth:1,borderColor:palette.line,flexDirection:'row',alignItems:'center',paddingHorizontal:14},searchIcon:{fontSize:25,color:palette.muted,marginRight:9},searchInput:{flex:1,color:palette.text,fontSize:13},searchHint:{color:palette.muted,fontSize:12},
 sectionHead:{paddingHorizontal:22,marginTop:22,marginBottom:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},sectionTitle:{fontSize:17,color:palette.text,fontWeight:'800'},filterText:{fontSize:12,color:palette.muted,fontWeight:'700'},
 chips:{maxHeight:37,marginLeft:20,flexGrow:0},chip:{paddingHorizontal:14,paddingVertical:9,borderRadius:20,backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line},chipActive:{backgroundColor:'#2C2547',borderColor:'#6552A5'},chipText:{fontSize:11,color:palette.muted,fontWeight:'700'},chipTextActive:{color:'#C8B9FF'},
 list:{paddingHorizontal:20,paddingTop:13,paddingBottom:110},card:{backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:18,padding:16,marginBottom:11},cardHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},categoryPill:{backgroundColor:'#24213A',paddingHorizontal:10,paddingVertical:5,borderRadius:8},categoryText:{fontSize:9,color:'#B9A9FF',fontWeight:'800',letterSpacing:.5},star:{fontSize:21,color:'#E9C978'},cardTitle:{color:palette.text,fontSize:15,fontWeight:'800',marginTop:12},cardBody:{color:'#969CB0',fontSize:11,lineHeight:17,marginTop:6},cardFoot:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:14,paddingTop:11,borderTopWidth:1,borderTopColor:palette.line},copyBtn:{backgroundColor:'#292344',paddingHorizontal:12,paddingVertical:8,borderRadius:9},copyText:{color:'#C8B9FF',fontSize:11,fontWeight:'800'},more:{color:palette.muted,fontSize:18,letterSpacing:2},
 empty:{alignItems:'center',paddingTop:50},emptyIcon:{fontSize:34,color:palette.accent},emptyTitle:{color:palette.text,fontSize:16,fontWeight:'800',marginTop:10},emptyText:{color:palette.muted,fontSize:12,marginTop:5},
 fab:{position:'absolute',bottom:24,right:20,backgroundColor:palette.accent2,borderRadius:17,paddingHorizontal:17,paddingVertical:14,flexDirection:'row',alignItems:'center',gap:8,elevation:8,shadowColor:'#000',shadowOpacity:.3,shadowRadius:10},fabText:{color:'#FFF',fontSize:22,fontWeight:'400',lineHeight:22},fabLabel:{color:'#FFF',fontWeight:'800',fontSize:12},
 modalWrap:{flex:1,justifyContent:'flex-end',backgroundColor:'#0009'},modalCard:{backgroundColor:'#111522',borderTopLeftRadius:25,borderTopRightRadius:25,borderWidth:1,borderColor:palette.line,padding:22,paddingBottom:Platform.OS==='ios'?35:24},modalHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:22},modalTitle:{fontSize:20,color:palette.text,fontWeight:'800'},close:{fontSize:19,color:palette.muted},fieldLabel:{fontSize:9,color:palette.muted,fontWeight:'800',letterSpacing:1.4,marginBottom:8},field:{backgroundColor:palette.panel,borderWidth:1,borderColor:palette.line,borderRadius:12,padding:13,color:palette.text,fontSize:13,marginBottom:17},textArea:{height:135},saveBtn:{backgroundColor:palette.accent2,padding:16,borderRadius:13,alignItems:'center'},saveText:{color:'#FFF',fontSize:13,fontWeight:'800'}
});
