interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
}

const allowedFolders = new Set(['avatars', 'covers', 'creator-posts', 'studio-attachments']);
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function authenticate(request: Request, env: Env) {
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const response = await fetch(env.SUPABASE_URL.replace(/\\/$/, '') + '/auth/v1/user', {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: authorization },
  });
  if (!response.ok) return null;
  const user = await response.json() as { id?: string };
  return user.id ? user : null;
}

async function signCloudinary(params: Record<string, string | number>, secret: string) {
  const serialized = Object.keys(params).sort().map((key) => key + '=' + params[key]).join('&') + secret;
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(serialized));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function ready(env: Env) {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    const url = new URL(request.url);
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, configured: ready(env), provider: 'cloudinary' });
    }
    if (!['/sign', '/assets'].includes(url.pathname)) return json({ error: 'Not found' }, 404);
    if (!ready(env)) return json({ error: 'Media service is not configured. Complete the Cloudinary Worker secrets first.' }, 503);

    const user = await authenticate(request, env);
    if (!user) return json({ error: 'A valid ORYN Craft sign-in is required.' }, 401);

    if (url.pathname === '/sign' && request.method === 'POST') {
      const body = await request.json().catch(() => null) as { folder?: string; fileName?: string; contentType?: string; resourceType?: string } | null;
      if (!body || !allowedFolders.has(body.folder || '')) return json({ error: 'Invalid media folder.' }, 400);
      const resourceType = body.resourceType === 'video' ? 'video' : body.resourceType === 'image' ? 'image' : '';
      if (!resourceType || !(body.contentType || '').startsWith(resourceType + '/')) return json({ error: 'Unsupported media type.' }, 400);
      const folder = 'oryn-craft/' + user.id + '/' + body.folder;
      const publicId = folder + '/' + crypto.randomUUID();
      const timestamp = Math.floor(Date.now() / 1000);
      const params = { folder, public_id: publicId, timestamp };
      const signature = await signCloudinary(params, env.CLOUDINARY_API_SECRET);
      return json({
        cloud_name: env.CLOUDINARY_CLOUD_NAME,
        api_key: env.CLOUDINARY_API_KEY,
        upload_url: 'https://api.cloudinary.com/v1_1/' + env.CLOUDINARY_CLOUD_NAME + '/' + resourceType + '/upload',
        folder,
        public_id: publicId,
        timestamp,
        signature,
      });
    }

    if (url.pathname === '/assets' && request.method === 'DELETE') {
      const body = await request.json().catch(() => null) as { public_id?: string; resource_type?: string } | null;
      const publicId = body?.public_id || '';
      const resourceType = body?.resource_type === 'video' ? 'video' : body?.resource_type === 'raw' ? 'raw' : 'image';
      if (!publicId.startsWith('oryn-craft/' + user.id + '/')) return json({ error: 'You can only delete your own media.' }, 403);
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = await signCloudinary({ public_id: publicId, timestamp }, env.CLOUDINARY_API_SECRET);
      const form = new URLSearchParams({
        public_id: publicId,
        timestamp: String(timestamp),
        api_key: env.CLOUDINARY_API_KEY,
        signature,
      });
      const response = await fetch('https://api.cloudinary.com/v1_1/' + env.CLOUDINARY_CLOUD_NAME + '/' + resourceType + '/destroy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
      });
      const result = await response.json().catch(() => ({})) as { result?: string; error?: { message?: string } };
      if (!response.ok || (result.result !== 'ok' && result.result !== 'not found')) {
        return json({ error: result.error?.message || 'Cloudinary could not delete this asset.' }, 502);
      }
      return json({ success: true, public_id: publicId, result: result.result });
    }

    return json({ error: 'Method not allowed' }, 405);
  },
};
