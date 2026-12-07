import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_ID = "adnantahirorg";
const FIREBASE_API_KEY = "AIzaSyBPq_LdJXOulSTe6GftTnGM44URVBwzbOs";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJson(value: unknown) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToBytes(pem: string) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "").replace(/-----END PRIVATE KEY-----/g, "").replace(/\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function googleAccessToken(serviceAccount: { client_email: string; private_key: string; token_uri?: string }) {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJson({ alg: "RS256", typ: "JWT" });
  const claim = encodeJson({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/identitytoolkit",
    aud: serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  });
  const unsigned = header + "." + claim;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + base64Url(signature);
  const tokenResponse = await fetch(serviceAccount.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const tokenBody = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenBody.access_token) throw new Error("Google service-account token exchange failed.");
  return tokenBody.access_token as string;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const body = await request.json().catch(() => ({}));
    const idToken = typeof body.idToken === "string" ? body.idToken : "";
    if (!idToken) return json({ error: "Firebase ID token is required." }, 400);

    // Verify the bearer token with Firebase before using the Admin credential.
    const lookupResponse = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      },
    );
    const lookup = await lookupResponse.json();
    const firebaseUser = lookup?.users?.[0];
    if (!lookupResponse.ok || !firebaseUser?.localId || firebaseUser.localId !== body.uid && body.uid) {
      return json({ error: "Firebase token is invalid or expired." }, 401);
    }

    if (firebaseUser.emailVerified !== true) {
      return json({ error: "Verify your email address before enabling ORYN Craft cloud access." }, 403);
    }

    const rawServiceAccount = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    if (!rawServiceAccount) return json({ error: "Firebase Admin service account secret is not configured." }, 503);
    const serviceAccount = JSON.parse(rawServiceAccount);
    if (serviceAccount.project_id !== PROJECT_ID || !serviceAccount.client_email || !serviceAccount.private_key) {
      return json({ error: "Firebase Admin service account does not match the configured project." }, 503);
    }

    const accessToken = await googleAccessToken(serviceAccount);
    const existingClaims = (() => {
      try { return firebaseUser.customAttributes ? JSON.parse(firebaseUser.customAttributes) : {}; }
      catch { return {}; }
    })();
    const updateResponse = await fetch(
      "https://identitytoolkit.googleapis.com/v1/projects/" + PROJECT_ID + "/accounts:update",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          localId: firebaseUser.localId,
          customAttributes: JSON.stringify({ ...existingClaims, role: "authenticated" }),
        }),
      },
    );
    const update = await updateResponse.json().catch(() => ({}));
    if (!updateResponse.ok) return json({ error: "Could not assign the Supabase authenticated role to this Firebase user.", details: update.error?.message }, 502);

    return json({ success: true, uid: firebaseUser.localId, role: "authenticated" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected role assignment error." }, 500);
  }
});
