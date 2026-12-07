const allowedFolders = new Set(['avatars', 'covers', 'creator-posts', 'studio-attachments']);
const FIREBASE_API_KEY = 'AIzaSyBPq_LdJXOulSTe6GftTnGM44URVBwzbOs';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function authenticate(request, env) {
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const token = authorization.slice(7);

  // Backward-compatible fallback for any legacy Supabase session during rollout.
  const legacyResponse = await fetch(env.SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/user', {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: authorization },
  });
  if (legacyResponse.ok) {
    const legacyUser = await legacyResponse.json();
    if (legacyUser.id) return legacyUser;
  }

  // Firebase ID tokens are verified by Firebase for this exact project.
  const firebaseResponse = await fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!firebaseResponse.ok) return null;
  const firebaseResult = await firebaseResponse.json();
  const firebaseUser = firebaseResult?.users?.[0];
  if (!firebaseUser?.localId) return null;

  // Resolve the preserved internal UUID used by existing Cloudinary/Blomp paths.
  const mappingResponse = await fetch(env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/get_or_create_app_user_id', {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!mappingResponse.ok) return null;
  const profileId = await mappingResponse.json();
  if (typeof profileId !== 'string' || !profileId) return null;
  return { id: profileId, firebase_uid: firebaseUser.localId, email: firebaseUser.email || null };
}

async function signCloudinary(params, secret) {
  const serialized = Object.keys(params).sort().map((key) => key + '=' + params[key]).join('&') + secret;
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(serialized));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function ready(env) {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

function s3Ready(env) {
  return Boolean(env.BLOMP_S3_ENDPOINT && env.BLOMP_S3_REGION && env.BLOMP_S3_BUCKET && env.BLOMP_S3_ACCESS_KEY_ID && env.BLOMP_S3_SECRET_ACCESS_KEY);
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (value) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
async function hmac(key, value, raw = false) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const result = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value));
  return raw ? new Uint8Array(result) : hex(result);
}
async function s3SigningKey(secret, date, region) {
  const kDate = await hmac(new TextEncoder().encode('AWS4' + secret), date, true);
  const kRegion = await hmac(kDate, region, true);
  const kService = await hmac(kRegion, 's3', true);
  return hmac(kService, 'aws4_request', true);
}
function awsEncode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
function amzDate(now = new Date()) {
  return now.toISOString().replace(/[:-]|\.\d{3}/g, '');
}
function s3ObjectUrl(env, key) {
  const endpoint = new URL(env.BLOMP_S3_ENDPOINT);
  const path = '/' + awsEncode(env.BLOMP_S3_BUCKET) + (key ? '/' + key.split('/').map(awsEncode).join('/') : '');
  return { endpoint, path, url: endpoint.origin + path };
}
async function presignS3(env, method, key, expires = 900, extraQuery = {}) {
  const { endpoint, path, url } = s3ObjectUrl(env, key);
  const now = new Date();
  const date = amzDate(now);
  const day = date.slice(0, 8);
  const scope = day + '/' + env.BLOMP_S3_REGION + '/s3/aws4_request';
  const params = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': env.BLOMP_S3_ACCESS_KEY_ID + '/' + scope,
    'X-Amz-Date': date,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host',
  };
  const allParams = { ...params, ...extraQuery };
  const query = Object.keys(allParams).sort().map((k) => awsEncode(k) + '=' + awsEncode(allParams[k] ?? '')).join('&');
  const canonical = [method, path, query, 'host:' + endpoint.host, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', date, scope, await sha256(canonical)].join('\n');
  const signature = await hmac(await s3SigningKey(env.BLOMP_S3_SECRET_ACCESS_KEY, day, env.BLOMP_S3_REGION), stringToSign);
  return url + '?' + query + '&X-Amz-Signature=' + signature;
}
async function s3Request(env, method, key = '', query = '', body = '') {
  const { endpoint, path } = s3ObjectUrl(env, key);
  const now = new Date();
  const date = amzDate(now);
  const day = date.slice(0, 8);
  const scope = day + '/' + env.BLOMP_S3_REGION + '/s3/aws4_request';
  const canonicalQuery = query;
  const payloadHash = await sha256(body);
  const canonicalHeaders = 'host:' + endpoint.host + '\n' + 'x-amz-content-sha256:' + payloadHash + '\n' + 'x-amz-date:' + date;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonical = [method, path, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', date, scope, await sha256(canonical)].join('\n');
  const signature = await hmac(await s3SigningKey(env.BLOMP_S3_SECRET_ACCESS_KEY, day, env.BLOMP_S3_REGION), stringToSign);
  const authorization = 'AWS4-HMAC-SHA256 Credential=' + env.BLOMP_S3_ACCESS_KEY_ID + '/' + scope + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;
  const url = endpoint.origin + path + (canonicalQuery ? '?' + canonicalQuery : '');
  return fetch(url, { method, headers: { Authorization: authorization, 'x-amz-date': date, 'x-amz-content-sha256': payloadHash, ...(body ? { 'Content-Type': 'application/xml' } : {}) }, body: body || undefined });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    const url = new URL(request.url);
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, configured: ready(env), provider: 'cloudinary', blomp_configured: s3Ready(env), storage_provider: s3Ready(env) ? 'blomp-s3-compatible' : null });
    }
    if (!['/sign', '/assets', '/s3/sign', '/s3/objects', '/s3/check', '/s3/download', '/s3/list', '/s3/multipart/initiate', '/s3/multipart/part', '/s3/multipart/complete', '/s3/multipart/abort'].includes(url.pathname)) return json({ error: 'Not found' }, 404);
    if ((['/sign', '/assets'].includes(url.pathname) && !ready(env)) || (url.pathname.startsWith('/s3/') && !s3Ready(env))) return json({ error: 'Requested media provider is not configured.' }, 503);

    const user = await authenticate(request, env);
    if (!user) return json({ error: 'A valid ORYN Craft sign-in is required.' }, 401);

    if (url.pathname === '/s3/check' && request.method === 'GET') {
      const query = 'list-type=2&max-keys=1';
      const response = await s3Request(env, 'GET', '', query);
      const body = await response.text();
      return json({ ok: response.ok, provider: 'blomp-s3-compatible', status: response.status, bucket_access: response.ok, response_excerpt: body.slice(0, 400) }, response.ok ? 200 : 502);
    }

    if (url.pathname === '/s3/sign' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'application/pdf', 'text/plain', 'application/zip', 'application/octet-stream']);
      if (!body || !allowed.has(body.contentType || '') || !Number.isFinite(body.size) || body.size <= 0 || body.size > 5 * 1024 * 1024 * 1024) return json({ error: 'Invalid file type or size. Maximum single PUT size is 5 GiB.' }, 400);
      const folder = String(body.folder || 'files').replace(/[^a-zA-Z0-9/_-]/g, '').split('/').filter(Boolean).join('/');
      if (!folder || folder.split('/').some((part) => part === '.' || part === '..')) return json({ error: 'Invalid storage folder.' }, 400);
      const safeName = String(body.filename || 'upload.bin').split(/[\\\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'upload.bin';
      const key = 'oryn-craft/' + user.id + '/' + folder + '/' + crypto.randomUUID() + '-' + safeName;
      const uploadUrl = await presignS3(env, 'PUT', key, 900);
      return json({ provider: 'blomp-s3-compatible', bucket: env.BLOMP_S3_BUCKET, key, upload_url: uploadUrl, method: 'PUT', headers: { 'Content-Type': body.contentType }, expires_in: 900 });
    }


    if (url.pathname === '/s3/list' && request.method === 'GET') {
      const prefix = 'oryn-craft/' + user.id + '/';
      const query = 'list-type=2&max-keys=1000&prefix=' + awsEncode(prefix);
      const response = await s3Request(env, 'GET', '', query);
      const xml = await response.text();
      if (!response.ok) return json({ error: 'Blomp list failed.', status: response.status, response_excerpt: xml.slice(0, 300) }, 502);
      const files = xml.split('<Contents>').slice(1).map((entry) => entry.split('</Contents>')[0]).map((part) => {
        const value = (tag) => { const open = '<' + tag + '>'; const close = '</' + tag + '>'; const start = part.indexOf(open); return start < 0 ? '' : part.slice(start + open.length, part.indexOf(close, start + open.length)).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); };
        return { key: value('Key'), bytes: Number(value('Size')) || 0, last_modified: value('LastModified'), etag: value('ETag').replace(/"/g, '') };
      });
      const total_bytes = files.reduce((sum, item) => sum + item.bytes, 0);
      return json({ provider: 'blomp-s3-compatible', files, total_bytes, capacity_bytes: 40 * 1024 * 1024 * 1024, truncated: xml.includes('<IsTruncated>true</IsTruncated>') });
    }

    if (url.pathname === '/s3/multipart/initiate' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const name = String(body?.filename || 'upload.bin').split(/[\\\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'upload.bin';
      const folder = String(body?.folder || 'files').replace(/[^a-zA-Z0-9/_-]/g, '').split('/').filter(Boolean).join('/');
      if (!folder || folder.split('/').some((part) => part === '.' || part === '..')) return json({ error: 'Invalid storage folder.' }, 400);
      const key = 'oryn-craft/' + user.id + '/' + folder + '/' + crypto.randomUUID() + '-' + name;
      const response = await s3Request(env, 'POST', key, 'uploads=', '');
      const xml = await response.text();
      if (!response.ok) return json({ error: 'Blomp multipart initiation failed.', status: response.status, response_excerpt: xml.slice(0, 400) }, 502);
      const uploadId = xml.split('<UploadId>')[1]?.split('</UploadId>')[0];
      if (!uploadId) return json({ error: 'Blomp did not return a multipart upload ID.', response_excerpt: xml.slice(0, 400) }, 502);
      return json({ key, upload_id: uploadId, provider: 'blomp-s3-compatible', part_size: 8 * 1024 * 1024 });
    }

    if (url.pathname === '/s3/multipart/part' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const key = String(body?.key || '');
      const uploadId = String(body?.upload_id || '');
      const partNumber = Number(body?.part_number);
      if (!key.startsWith('oryn-craft/' + user.id + '/') || !uploadId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) return json({ error: 'Invalid multipart part request.' }, 400);
      const upload_url = await presignS3(env, 'PUT', key, 3600, { partNumber: String(partNumber), uploadId });
      return json({ upload_url, part_number: partNumber, expires_in: 3600 });
    }

    if (url.pathname === '/s3/multipart/complete' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const key = String(body?.key || '');
      const uploadId = String(body?.upload_id || '');
      const parts = Array.isArray(body?.parts) ? body.parts : [];
      if (!key.startsWith('oryn-craft/' + user.id + '/') || !uploadId || !parts.length || parts.length > 10000) return json({ error: 'Invalid multipart completion request.' }, 400);
      const xml = '<CompleteMultipartUpload>' + parts.map((part) => '<Part><PartNumber>' + Number(part.part_number) + '</PartNumber><ETag>' + '"' + String(part.etag || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '') + '"' + '</ETag></Part>').join('') + '</CompleteMultipartUpload>';
      const query = 'uploadId=' + awsEncode(uploadId);
      const response = await s3Request(env, 'POST', key, query, xml);
      const result = await response.text();
      if (!response.ok) return json({ error: 'Blomp multipart completion failed.', status: response.status, response_excerpt: result.slice(0, 400) }, 502);
      return json({ success: true, key, result_excerpt: result.slice(0, 300) });
    }

    if (url.pathname === '/s3/multipart/abort' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const key = String(body?.key || '');
      const uploadId = String(body?.upload_id || '');
      if (!key.startsWith('oryn-craft/' + user.id + '/') || !uploadId) return json({ error: 'Invalid multipart abort request.' }, 400);
      const response = await s3Request(env, 'DELETE', key, 'uploadId=' + awsEncode(uploadId));
      const result = await response.text();
      if (!response.ok) return json({ error: 'Blomp multipart abort failed.', status: response.status, response_excerpt: result.slice(0, 300) }, 502);
      return json({ success: true, key });
    }

    if (url.pathname === '/s3/download' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const key = body && body.key || '';
      if (!key.startsWith('oryn-craft/' + user.id + '/')) return json({ error: 'You can only access your own storage objects.' }, 403);
      return json({ provider: 'blomp-s3-compatible', key, download_url: await presignS3(env, 'GET', key, 900), expires_in: 900 });
    }

    if (url.pathname === '/s3/objects' && request.method === 'DELETE') {
      const body = await request.json().catch(() => null);
      const key = body && body.key || '';
      if (!key.startsWith('oryn-craft/' + user.id + '/')) return json({ error: 'You can only delete your own storage objects.' }, 403);
      const response = await s3Request(env, 'DELETE', key);
      const responseText = await response.text();
      if (!response.ok && response.status !== 404) return json({ error: 'Blomp object deletion failed.', status: response.status, response_excerpt: responseText.slice(0, 300) }, 502);
      return json({ success: true, key, status: response.status });
    }

    if (url.pathname === '/sign' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || !allowedFolders.has(body.folder || '')) return json({ error: 'Invalid media folder.' }, 400);
      const resourceType = body.resourceType === 'video' ? 'video' : body.resourceType === 'image' ? 'image' : '';
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']);
      if (!resourceType || !allowedTypes.has(body.contentType || '') || !(body.contentType || '').startsWith(resourceType + '/')) return json({ error: 'Unsupported media type.' }, 400);
      const folder = 'oryn-craft/' + user.id + '/' + body.folder;
      const publicId = crypto.randomUUID();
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
      const body = await request.json().catch(() => null);
      const publicId = body && body.public_id || '';
      const resourceType = body && body.resource_type === 'video' ? 'video' : body && body.resource_type === 'raw' ? 'raw' : 'image';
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
      const result = await response.json().catch(() => ({}));
      if (!response.ok || (result.result !== 'ok' && result.result !== 'not found')) {
        return json({ error: result.error && result.error.message || 'Cloudinary could not delete this asset.' }, 502);
      }
      return json({ success: true, public_id: publicId, result: result.result });
    }

    return json({ error: 'Method not allowed' }, 405);
  },
};
