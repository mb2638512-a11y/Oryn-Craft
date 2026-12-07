import { getSupabase } from './client';
import { getCurrentAppUserId } from './appIdentity';

export type CloudPrompt = {
  id: string;
  owner_id: string;
  title: string;
  prompt_body: string;
  category: string;
  tags: string[];
  negative_prompt: string;
  attachments: Array<{ path: string; url?: string; public_id?: string; type: 'image' | 'video'; name?: string; content_type?: string; bytes?: number }>;
  collection: string;
  is_favorite: boolean;
  usage_count: number;
  last_used_at: string | null;
  status: 'draft' | 'published';
  published_post_id: string | null;
  created_at: string;
  updated_at: string;
};

export type SaveCloudPromptInput = Pick<CloudPrompt,
  'title' | 'prompt_body' | 'category' | 'tags' | 'negative_prompt' | 'attachments' | 'collection' | 'is_favorite'
> & { id?: string };

function client() { return getSupabase() as any; }

async function requireUser() {
  const id = await getCurrentAppUserId();
  if (!id) throw new Error('Sign in to use your cloud library.');
  return { id };
}

/** Drafts are cloud records from the moment they are saved. */
export async function saveCloudPrompt(input: SaveCloudPromptInput): Promise<CloudPrompt> {
  const user = await requireUser();
  const db = client();
  const payload = {
    owner_id: user.id,
    title: input.title.trim(),
    prompt_body: input.prompt_body,
    category: input.category || 'Other',
    tags: input.tags || [],
    negative_prompt: input.negative_prompt || '',
    attachments: input.attachments || [],
    collection: input.collection || '',
    is_favorite: Boolean(input.is_favorite),
    updated_at: new Date().toISOString(),
    status: 'draft',
  };

  if (input.id) {
    const { data: previous, error: readError } = await db.from('prompt_library')
      .select('title,prompt_body,category,tags,negative_prompt')
      .eq('id', input.id).eq('owner_id', user.id).single();
    if (readError) throw readError;
    const changed = previous.title !== payload.title || previous.prompt_body !== payload.prompt_body ||
      previous.category !== payload.category || previous.negative_prompt !== payload.negative_prompt ||
      JSON.stringify(previous.tags) !== JSON.stringify(payload.tags);
    if (changed) {
      const { error: versionError } = await db.from('prompt_library_versions').insert({
        prompt_id: input.id, owner_id: user.id, title: previous.title,
        prompt_body: previous.prompt_body, category: previous.category,
        tags: previous.tags || [], negative_prompt: previous.negative_prompt || '',
      });
      if (versionError) throw versionError;
    }
    const { data, error } = await db.from('prompt_library').update(payload)
      .eq('id', input.id).eq('owner_id', user.id).select('*').single();
    if (error) throw error;
    return data as CloudPrompt;
  }

  const { data, error } = await db.from('prompt_library').insert(payload).select('*').single();
  if (error) throw error;
  return data as CloudPrompt;
}

export async function listCloudPrompts(): Promise<CloudPrompt[]> {
  await requireUser();
  const { data, error } = await client().from('prompt_library').select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data || []) as CloudPrompt[];
}

export async function deleteCloudPrompt(id: string): Promise<void> {
  const user = await requireUser();
  const { error } = await client().from('prompt_library').delete()
    .eq('id', id).eq('owner_id', user.id);
  if (error) throw error;
}

export async function publishCloudPrompt(id: string): Promise<string> {
  await requireUser();
  const { data, error } = await client().rpc('publish_library_prompt', { p_prompt_id: id });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('Cloud publish did not return a post ID.');
  return data;
}

export async function listCloudPromptVersions(promptId: string) {
  const user = await requireUser();
  const { data, error } = await client().from('prompt_library_versions').select('*')
    .eq('prompt_id', promptId).eq('owner_id', user.id).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

/** Subscribe to the signed-in user's prompt changes across Web and Android. */
export async function subscribeToCloudPrompts(onChange: () => void) {
  const user = await requireUser();
  const channel = client().channel('prompt-library:' + user.id)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'prompt_library', filter: 'owner_id=eq.' + user.id,
    }, onChange)
    .subscribe();
  return () => { void client().removeChannel(channel); };
}
