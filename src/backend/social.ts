import { getSupabase } from './client';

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
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before publishing.');
  const { data, error } = await supabase.from('creator_posts').insert({
    user_id: user.id,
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
  const supabase = getSupabase();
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
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to view your following feed.');
  const { data: follows, error: followError } = await supabase
    .from('follows').select('following_id').eq('follower_id', user.id);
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
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to follow creators.');
  if (user.id === creatorId) throw new Error('You cannot follow yourself.');
  const { error } = await supabase.from('follows').insert({ follower_id: user.id, following_id: creatorId });
  if (error && error.code !== '23505') throw error;
}

export async function unfollowCreator(creatorId: string) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to unfollow creators.');
  const { error } = await supabase.from('follows').delete()
    .eq('follower_id', user.id).eq('following_id', creatorId);
  if (error) throw error;
}

export async function togglePostLike(postId: string, liked: boolean) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to like posts.');
  const query = supabase.from('post_likes');
  const result = liked
    ? await query.delete().eq('post_id', postId).eq('user_id', user.id)
    : await query.insert({ post_id: postId, user_id: user.id });
  if (result.error) throw result.error;
}

export async function addPostComment(postId: string, body: string) {
  const normalizedBody = body.trim();
  if (!normalizedBody) throw new Error('Comment cannot be empty.');
  if (normalizedBody.length > 2000) throw new Error('Comments are limited to 2,000 characters.');
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to comment.');
  const { data, error } = await supabase.from('post_comments')
    .insert({ post_id: postId, user_id: user.id, body: normalizedBody })
    .select().single();
  if (error) throw error;
  return data;
}

export async function createBoard(title: string, description = '', visibility: 'public' | 'private' = 'private') {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to create boards.');
  const { data, error } = await supabase.from('boards')
    .insert({ user_id: user.id, title: title.trim(), description, visibility })
    .select().single();
  if (error) throw error;
  return data;
}

export async function uploadCreatorMedia(uri: string, fileName: string, contentType: string) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before uploading media.');
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read the selected local media file.');
  const blob = await response.blob();
  const allowedTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']);
  if (!allowedTypes.has(contentType)) throw new Error('This media format is not supported by creator uploads.');
  if (blob.size > 25 * 1024 * 1024) throw new Error('Creator uploads are limited to 25 MB per file.');
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'upload';
  const path = user.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '-' + safeName;
  const { error } = await supabase.storage.from('creator-media').upload(path, blob, {
    contentType,
    upsert: false,
    cacheControl: '3600',
  });
  if (error) throw error;
  const { data } = supabase.storage.from('creator-media').getPublicUrl(path);
  return { path, url: data.publicUrl, type: contentType.startsWith('video/') ? 'video' as const : 'image' as const, name: fileName };
}

export async function addPostToBoard(boardId: string, postId: string) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before saving to a board.');
  const { error } = await supabase.from('board_posts').insert({
    board_id: boardId,
    post_id: postId,
    added_by: user.id,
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
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before editing a post.');
  const { data: current, error: readError } = await supabase.from('creator_posts')
    .select('media').eq('id', postId).eq('user_id', user.id).single();
  if (readError) throw readError;
  const media = Array.isArray(current.media) ? current.media as Array<{path?:string}> : [];
  const mediaPaths = media.map((item) => item.path).filter((path): path is string => Boolean(path));
  if (changes.visibility === 'private' && mediaPaths.length) {
    const { error: mediaError } = await supabase.storage.from('creator-media').remove(mediaPaths);
    if (mediaError) throw new Error('Could not make the attached public media private. The post was not changed.');
  }
  const { error } = await supabase.from('creator_posts').update({
    title: changes.title.trim(),
    prompt_body: changes.prompt_body,
    category: changes.category,
    visibility: changes.visibility,
    ...(changes.visibility === 'private' ? { media: [] } : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', postId).eq('user_id', user.id);
  if (error) throw error;
}

export async function deleteCreatorPost(postId: string) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before deleting a post.');
  const { data: current, error: readError } = await supabase.from('creator_posts')
    .select('media').eq('id', postId).eq('user_id', user.id).single();
  if (readError) throw readError;
  const media = Array.isArray(current.media) ? current.media as Array<{path?:string}> : [];
  const mediaPaths = media.map((item) => item.path).filter((path): path is string => Boolean(path));
  const { error } = await supabase.from('creator_posts').delete().eq('id', postId).eq('user_id', user.id);
  if (error) throw error;
  if (mediaPaths.length) {
    const { error: cleanupError } = await supabase.storage.from('creator-media').remove(mediaPaths);
    if (cleanupError) throw new Error('Post deleted, but its uploaded media could not be cleaned up: ' + cleanupError.message);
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
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to view your posts.');
  const { data: posts, error } = await supabase.from('creator_posts')
    .select('*').eq('user_id', user.id)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(from, from + limit - 1);
  if (error) throw error;
  if (!posts?.length) return [];
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id, username, display_name, avatar_path').eq('id', user.id).maybeSingle();
  if (profileError) throw profileError;
  return posts.map((post) => ({ ...post, profile: profile || null }));
}


export async function getCreatorProfile(creatorId: string) {
  const supabase = getSupabase();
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
