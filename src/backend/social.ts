import { getSupabase } from './client';
import { getCurrentAppIdentity, getCurrentAppUserId } from './appIdentity';
import * as FileSystem from 'expo-file-system/legacy';

export type PublishPromptInput = {
  title: string;
  prompt_body: string;
  category?: string;
  tags?: string[];
  negative_prompt?: string | null;
  media?: Array<{ path: string; type: 'image' | 'video'; name?: string }>;
  visibility?: 'public' | 'unlisted' | 'private';
};

export async function publishPrompt(input: PublishPromptInput) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in before publishing.');
  const { data, error } = await supabase.from('creator_posts').insert({
    user_id: userId,
    title: input.title.trim(),
    prompt_body: input.prompt_body,
    category: input.category || 'Other',
    tags: input.tags || [],
    negative_prompt: input.negative_prompt || null,
    media: input.media || [],
    visibility: input.visibility || 'public',
  }).select().single();
  if (error) throw error;
  return data;
}

export async function getPublicFeed(limit = 30, from = 0) {
  const supabase = getSupabase() as any;
  const { data: posts, error } = await supabase.from('creator_posts')
    .select('*').eq('visibility', 'public')
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, from + limit - 1);
  if (error) throw error;
  const userIds = [...new Set((posts || []).map((post) => post.user_id))];
  if (!userIds.length) return [];
  const { data: profiles, error: profileError } = await supabase.from('profiles')
    .select('id, username, display_name, avatar_path').in('id', userIds);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));
  return (posts || []).map((post) => ({ ...post, profile: byId.get(post.user_id) || null }));
}

export async function getFollowingFeed(limit = 30, from = 0) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to view your following feed.');
  const { data: follows, error: followError } = await supabase
    .from('follows').select('following_id').eq('follower_id', userId);
  if (followError) throw followError;
  const ids = (follows || []).map((item) => item.following_id);
  if (!ids.length) return [];
  const { data: posts, error } = await supabase.from('creator_posts')
    .select('*').eq('visibility', 'public').in('user_id', ids)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, from + limit - 1);
  if (error) throw error;
  const { data: profiles, error: profileError } = await supabase.from('profiles')
    .select('id, username, display_name, avatar_path').in('id', ids);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));
  return (posts || []).map((post) => ({ ...post, profile: byId.get(post.user_id) || null }));
}

export async function followCreator(creatorId: string) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to follow creators.');
  if (userId === creatorId) throw new Error('You cannot follow yourself.');
  const { error } = await supabase.from('follows').insert({ follower_id: userId, following_id: creatorId });
  if (error && error.code !== '23505') throw error;
}

export async function unfollowCreator(creatorId: string) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to unfollow creators.');
  const { error } = await supabase.from('follows').delete()
    .eq('follower_id', userId).eq('following_id', creatorId);
  if (error) throw error;
}

export async function togglePostLike(postId: string, liked: boolean) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to like posts.');
  const query = supabase.from('post_likes');
  const result = liked
    ? await query.delete().eq('post_id', postId).eq('user_id', userId)
    : await query.insert({ post_id: postId, user_id: userId });
  if (result.error) throw result.error;
}

export async function addPostComment(postId: string, body: string) {
  const normalizedBody = body.trim();
  if (!normalizedBody) throw new Error('Comment cannot be empty.');
  if (normalizedBody.length > 2000) throw new Error('Comments are limited to 2,000 characters.');
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to comment.');
  const { data, error } = await supabase.from('post_comments')
    .insert({ post_id: postId, user_id: userId, body: normalizedBody })
    .select().single();
  if (error) throw error;
  return data;
}

export async function createBoard(title: string, description = '', visibility: 'public' | 'private' = 'private') {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to create boards.');
  const { data, error } = await supabase.from('boards')
    .insert({ user_id: userId, title: title.trim(), description, visibility })
    .select().single();
  if (error) throw error;
  return data;
}

export type CreatorMediaFolder = 'avatars' | 'covers' | 'creator-posts' | 'studio-attachments';
export type CreatorMediaUpload = { path: string; url: string; type: 'image' | 'video'; name: string; public_id: string; bytes?: number; width?: number; height?: number; duration?: number };

const mediaUploadEndpoint = process.env.EXPO_PUBLIC_MEDIA_UPLOAD_ENDPOINT || 'https://oryn-craft-media.oryncraft.workers.dev';

async function mediaWorkerRequest(path: string, accessToken: string, body: Record<string, unknown>, method: 'GET' | 'POST' | 'DELETE' = 'POST') {
  if (!mediaUploadEndpoint) throw new Error('Cloudinary upload service abhi configure nahi hai. App update ke baad service endpoint set karna hoga.');
  const response = await fetch(mediaUploadEndpoint.replace(/\/$/, '') + path, {
    method,
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || 'Cloud media service request failed (' + response.status + ').');
  return payload;
}

function cloudinaryPublicIdFromUrl(value: string): string | null {
  if (!/^https:\/\//i.test(value)) return null;
  try {
    const pathname = new URL(value).pathname;
    const match = pathname.match(/\/(?:image|video|raw)\/upload\/(?:v\d+\/)?(.+)$/);
    if (!match) return null;
    return match[1].replace(/\.[a-zA-Z0-9]+$/, '');
  } catch { return null; }
}

export async function uploadCreatorMedia(uri: string, fileName: string, contentType: string, folder: CreatorMediaFolder = 'creator-posts'): Promise<CreatorMediaUpload> {
  const supabase = getSupabase() as any;
  const identity = await getCurrentAppIdentity();
  if (!identity) throw new Error('Sign in before uploading media.');
  const session = { user: { id: identity.id }, access_token: identity.accessToken };
  const allowedTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']);
  if (!allowedTypes.has(contentType)) throw new Error('This media format is not supported by creator uploads.');
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read the selected local media file.');
  const blob = await response.blob();
  const maxBytes = contentType.startsWith('video/') ? 100 * 1024 * 1024 : 10 * 1024 * 1024;
  if (blob.size > maxBytes) throw new Error('Cloudinary upload limit exceeded for this file type.');
  const resourceType = contentType.startsWith('video/') ? 'video' : 'image';
  if (folder === 'studio-attachments') {
    const signed = await mediaWorkerRequest('/s3/sign', session.access_token, {
      filename: fileName || 'prompt-attachment', contentType, size: blob.size, folder,
    });
    const stored = await fetch(signed.upload_url, {
      method: 'PUT', headers: { 'Content-Type': contentType }, body: blob,
    });
    if (!stored.ok) throw new Error('Cloud attachment upload failed (' + stored.status + ').');
    const { error: indexError } = await supabase.from('blomp_objects').insert({
      user_id: session.user.id, object_key: signed.key, file_name: fileName || 'prompt-attachment',
      content_type: contentType, bytes: blob.size,
    });
    if (indexError) {
      try { await mediaWorkerRequest('/s3/objects', session.access_token, { key: signed.key }, 'DELETE'); } catch {}
      throw new Error('Attachment uploaded but its cloud index could not be saved: ' + indexError.message);
    }
    const download = await mediaWorkerRequest('/s3/download', session.access_token, { key: signed.key });
    return {
      path: 'blomp:' + signed.key, public_id: 'blomp:' + signed.key,
      url: download.download_url, type: resourceType, name: fileName,
      bytes: blob.size,
    };
  }
  const signed = await mediaWorkerRequest('/sign', session.access_token, { folder, fileName, contentType, resourceType });
  const form = new FormData();
  form.append('file', blob as any, fileName || 'upload');
  form.append('api_key', signed.api_key);
  form.append('timestamp', String(signed.timestamp));
  form.append('folder', signed.folder);
  form.append('public_id', signed.public_id);
  form.append('signature', signed.signature);
  const uploadedResponse = await fetch(signed.upload_url, { method: 'POST', body: form });
  const uploaded = await uploadedResponse.json().catch(() => ({}));
  if (!uploadedResponse.ok || !uploaded.secure_url || !uploaded.public_id) {
    throw new Error(uploaded?.error?.message || 'Cloudinary media upload failed.');
  }
  const record = {
    owner_id: session.user.id,
    provider: 'cloudinary',
    public_id: uploaded.public_id,
    resource_type: uploaded.resource_type || resourceType,
    delivery_url: uploaded.secure_url,
    folder,
    original_filename: fileName,
    content_type: contentType,
    bytes: Number(uploaded.bytes) || blob.size,
    width: uploaded.width || null,
    height: uploaded.height || null,
    duration: uploaded.duration || null,
  };
  const { error: recordError } = await supabase.from('media_assets').insert(record);
  if (recordError) {
    try { await mediaWorkerRequest('/assets', session.access_token, { public_id: uploaded.public_id, resource_type: uploaded.resource_type || resourceType }, 'DELETE'); } catch {}
    throw new Error('Media uploaded but its secure ownership record could not be saved: ' + recordError.message);
  }
  return {
    path: uploaded.public_id,
    public_id: uploaded.public_id,
    url: uploaded.secure_url,
    type: resourceType,
    name: fileName,
    bytes: Number(uploaded.bytes) || blob.size,
    width: uploaded.width,
    height: uploaded.height,
    duration: uploaded.duration,
  };
}



export type BlompFileUpload = { path: string; key: string; name: string; content_type: string; bytes: number; provider: 'blomp-s3-compatible' };
export type BlompStoredFile = { id: string; object_key: string; file_name: string; content_type: string; bytes: number; created_at: string };
export type BlompUploadProgress = { loaded: number; total: number; percent: number; part: number; parts: number };
export type BlompUploadSession = { key: string; upload_id: string; parts: Array<{ part_number: number; etag: string }> };

async function currentBlompSession() {
  const supabase = getSupabase() as any;
  const identity = await getCurrentAppIdentity();
  if (!identity) throw new Error('Sign in before using cloud storage.');
  return { supabase, session: { user: { id: identity.id }, access_token: identity.accessToken } };
}

/** Upload any file size supported by the 40 GB account using S3 multipart chunks. */

export async function uploadBlompFile(
  uri: string,
  fileName: string,
  contentType: string,
  folder = 'files',
  onProgress?: (progress: BlompUploadProgress) => void,
  resumeSession?: BlompUploadSession,
  onSession?: (session: BlompUploadSession | null) => void,
): Promise<BlompFileUpload> {
  const { supabase, session } = await currentBlompSession();
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || !('size' in info) || !info.size) throw new Error('Selected file is missing or empty.');
  const fileSize = info.size;
  const partSize = 8 * 1024 * 1024;
  const totalParts = Math.ceil(fileSize / partSize);
  if (totalParts > 10000) throw new Error('This file exceeds the S3 multipart limit of 10,000 parts.');
  const mime = contentType || 'application/octet-stream';
  const initiated = resumeSession || await mediaWorkerRequest('/s3/multipart/initiate', session.access_token, {
    filename: fileName || 'upload.bin', contentType: mime, folder,
  });
  const uploadedParts: Array<{ part_number: number; etag: string }> = [...(initiated.parts || [])];
  const persistSession = () => onSession?.({ key: initiated.key, upload_id: initiated.upload_id, parts: [...uploadedParts] });
  persistSession();
  for (let part = 0; part < totalParts; part++) {
    if (uploadedParts.some((item) => item.part_number === part + 1)) continue;
    const offset = part * partSize;
    const length = Math.min(partSize, fileSize - offset);
    let lastError: unknown = null;
    let etag = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
          position: offset,
          length,
        });
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        const chunk = new Blob([bytes], { type: mime });
        const signed = await mediaWorkerRequest('/s3/multipart/part', session.access_token, {
          key: initiated.key, upload_id: initiated.upload_id, part_number: part + 1,
        });
        const partResponse = await fetch(signed.upload_url, {
          method: 'PUT', headers: { 'Content-Type': mime }, body: chunk,
        });
        if (!partResponse.ok) throw new Error('Blomp part ' + (part + 1) + ' failed (' + partResponse.status + ').');
        etag = (partResponse.headers.get('ETag') || partResponse.headers.get('etag') || '').replace(/^"|"$/g, '');
        if (!etag) throw new Error('Blomp did not return an ETag for part ' + (part + 1) + '; multipart completion cannot be verified.');
        lastError = null;
        break;
      } catch (error) { lastError = error; }
    }
    if (lastError) {
      persistSession();
      throw lastError instanceof Error ? lastError : new Error('Multipart upload failed. You can resume the completed parts.');
    }
    uploadedParts.push({ part_number: part + 1, etag });
    persistSession();
    const loaded = uploadedParts.reduce((sum, item) => sum + (item.part_number === totalParts ? fileSize - (totalParts - 1) * partSize : partSize), 0);
    onProgress?.({ loaded, total: fileSize, percent: Math.round((loaded / fileSize) * 100), part: part + 1, parts: totalParts });
  }
  await mediaWorkerRequest('/s3/multipart/complete', session.access_token, {
    key: initiated.key, upload_id: initiated.upload_id, parts: uploadedParts.sort((a,b)=>a.part_number-b.part_number),
  });
  onSession?.(null);
  const { error: recordError } = await supabase.from('blomp_objects').insert({
    user_id: session.user.id, object_key: initiated.key, file_name: fileName || 'upload.bin',
    content_type: mime, bytes: fileSize,
  });
  if (recordError) {
    try { await mediaWorkerRequest('/s3/objects', session.access_token, { key: initiated.key }, 'DELETE'); } catch {}
    throw new Error('File uploaded but storage index could not be saved: ' + recordError.message);
  }
  return { path: 'blomp:' + initiated.key, key: initiated.key, name: fileName || 'upload.bin', content_type: mime, bytes: fileSize, provider: 'blomp-s3-compatible' };
}

export async function abortBlompUpload(sessionInfo: BlompUploadSession) {
  const { session } = await currentBlompSession();
  await mediaWorkerRequest('/s3/multipart/abort', session.access_token, { key: sessionInfo.key, upload_id: sessionInfo.upload_id });
}

export async function listBlompFiles(): Promise<BlompStoredFile[]> {
  const { supabase } = await currentBlompSession();
  const { data, error } = await supabase.from('blomp_objects').select('id, object_key, file_name, content_type, bytes, created_at').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as BlompStoredFile[];
}

export async function checkBlompStorage() {
  const { session } = await currentBlompSession();
  return mediaWorkerRequest('/s3/check', session.access_token, {}, 'GET');
}

export async function getBlompDownloadUrl(assetPath: string): Promise<string> {
  const { session } = await currentBlompSession();
  const key = assetPath.startsWith('blomp:') ? assetPath.slice('blomp:'.length) : assetPath;
  const signed = await mediaWorkerRequest('/s3/download', session.access_token, { key });
  return signed.download_url;
}

export async function deleteBlompFile(file: Pick<BlompStoredFile, 'id' | 'object_key'>) {
  const { supabase, session } = await currentBlompSession();
  await mediaWorkerRequest('/s3/objects', session.access_token, { key: file.object_key }, 'DELETE');
  const { error } = await supabase.from('blomp_objects').delete().eq('id', file.id).eq('user_id', session.user.id);
  if (error) throw error;
}

export async function deleteCreatorMedia(assetPath: string, resourceType: 'image' | 'video' | 'raw' = 'image') {
  if (!assetPath) return;
  const supabase = getSupabase() as any;
  const identity = await getCurrentAppIdentity();
  if (!identity) throw new Error('Sign in before deleting media.');
  const session = { user: { id: identity.id }, access_token: identity.accessToken };
  if (assetPath.startsWith('blomp:')) {
    const key = assetPath.slice('blomp:'.length);
    await mediaWorkerRequest('/s3/objects', session.access_token, { key }, 'DELETE');
    const { error } = await supabase.from('blomp_objects').delete()
      .eq('user_id', session.user.id).eq('object_key', key);
    if (error) throw error;
    return;
  }
  if (!assetPath.startsWith('http') && assetPath.startsWith(session.user.id + '/')) {
    const { error } = await supabase.storage.from('creator-media').remove([assetPath]);
    if (error) throw error;
    return;
  }
  const publicId = cloudinaryPublicIdFromUrl(assetPath) || assetPath;
  await mediaWorkerRequest('/assets', session.access_token, { public_id: publicId, resource_type: resourceType }, 'DELETE');
  const { error } = await supabase.from('media_assets').delete().eq('owner_id', session.user.id).eq('public_id', publicId);
  if (error) throw error;
}

export async function addPostToBoard(boardId: string, postId: string) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in before saving to a board.');
  const { error } = await supabase.from('board_posts').insert({
    board_id: boardId,
    post_id: postId,
    added_by: userId,
  });
  if (error && error.code !== '23505') throw error;
}

export async function getPostComments(postId: string) {
  const { data, error } = await getSupabase().from('post_comments')
    .select('id, body, created_at, user_id')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return data || [];
}

export async function updateCreatorPost(postId: string, changes: { title: string; prompt_body: string; category: string; visibility: 'public' | 'unlisted' | 'private' }) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in before editing a post.');
  const { data: current, error: readError } = await supabase.from('creator_posts')
    .select('media').eq('id', postId).eq('user_id', userId).single();
  if (readError) throw readError;
  const media = Array.isArray(current.media) ? current.media as Array<{path?:string;type?:'image'|'video'}> : [];
  const mediaPaths = media.filter((item): item is {path:string;type?:'image'|'video'} => Boolean(item.path));
  if (changes.visibility === 'private' && mediaPaths.length) {
    for (const item of mediaPaths) await deleteCreatorMedia(item.path, item.type === 'video' ? 'video' : 'image');
  }
  const { error } = await supabase.from('creator_posts').update({
    title: changes.title.trim(),
    prompt_body: changes.prompt_body,
    category: changes.category,
    visibility: changes.visibility,
    ...(changes.visibility === 'private' ? { media: [] } : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', postId).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteCreatorPost(postId: string) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in before deleting a post.');
  const { data: current, error: readError } = await supabase.from('creator_posts')
    .select('media').eq('id', postId).eq('user_id', userId).single();
  if (readError) throw readError;
  const media = Array.isArray(current.media) ? current.media as Array<{path?:string;type?:'image'|'video'}> : [];
  const mediaPaths = media.filter((item): item is {path:string;type?:'image'|'video'} => Boolean(item.path));
  const { error } = await supabase.from('creator_posts').delete().eq('id', postId).eq('user_id', userId);
  if (error) throw error;
  if (mediaPaths.length) {
    for (const item of mediaPaths) await deleteCreatorMedia(item.path, item.type === 'video' ? 'video' : 'image');
  }
}

export async function recordPostView(postId: string) {
  const { error } = await getSupabase().rpc('record_creator_post_view', { p_post_id: postId });
  if (error) throw error;
}

export async function recordPostCopy(postId: string) {
  const { error } = await getSupabase().rpc('record_creator_post_copy', { p_post_id: postId });
  if (error) throw error;
}

export async function getPostMetrics(postIds: string[]) {
  if (!postIds.length) return [];
  const { data, error } = await getSupabase().rpc('get_creator_post_metrics', { p_post_ids: postIds });
  if (error) throw error;
  return data || [];
}


export async function getMyCreatorPosts(limit = 30, from = 0) {
  const supabase = getSupabase() as any;
  const userId = await getCurrentAppUserId();
  if (!userId) throw new Error('Sign in to view your posts.');
  const { data: posts, error } = await supabase.from('creator_posts')
    .select('*').eq('user_id', userId)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(from, from + limit - 1);
  if (error) throw error;
  if (!posts?.length) return [];
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id, username, display_name, avatar_path').eq('id', userId).maybeSingle();
  if (profileError) throw profileError;
  return posts.map((post) => ({ ...post, profile: profile || null }));
}


export async function getCreatorProfile(creatorId: string) {
  const supabase = getSupabase() as any;
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id, username, display_name, bio, avatar_path')
    .eq('id', creatorId).maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error('Creator profile not found.');
  const [postsResult, followersResult, followingResult] = await Promise.all([
    supabase.from('creator_posts').select('*', { count: 'exact' })
      .eq('user_id', creatorId).eq('visibility', 'public')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(30),
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', creatorId),
    supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', creatorId),
  ]);
  if (postsResult.error) throw postsResult.error;
  if (followersResult.error) throw followersResult.error;
  if (followingResult.error) throw followingResult.error;
  return {
    profile,
    posts: (postsResult.data || []).map((post) => ({ ...post, profile })),
    postCount: postsResult.count || 0,
    followers: followersResult.count || 0,
    following: followingResult.count || 0,
  };
}
