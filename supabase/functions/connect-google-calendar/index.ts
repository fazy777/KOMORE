import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {...corsHeaders, 'Content-Type': 'application/json'},
});

function decodeKey(value: string): Uint8Array {
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
  if (bytes.length !== 32) throw new Error('Encryption key must decode to 32 bytes.');
  return bytes;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', {headers: corsHeaders});
  if (request.method !== 'POST') return json({error: 'Use POST.'}, 405);
  const authorization = request.headers.get('Authorization');
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const clientId = Deno.env.get('GOOGLE_WEB_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_WEB_CLIENT_SECRET');
  const encryptionKey = Deno.env.get('GOOGLE_TOKEN_ENCRYPTION_KEY');
  if (!authorization || !url || !anonKey || !serviceKey || !clientId || !clientSecret || !encryptionKey) {
    return json({error: 'Calendar connection is not configured.'}, 500);
  }

  try {
    const authClient = createClient(url, anonKey, {global: {headers: {Authorization: authorization}}, auth: {persistSession: false}});
    const {data: userData, error: authError} = await authClient.auth.getUser();
    if (authError || !userData.user) return json({error: 'Sign in again to connect Google Calendar.'}, 401);
    const body = await request.json();
    if (typeof body?.serverAuthCode !== 'string' || body.serverAuthCode.length < 10 || body.serverAuthCode.length > 4096) {
      return json({error: 'A valid Google authorization code is required.'}, 400);
    }

    const form = new URLSearchParams({
      code: body.serverAuthCode,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: '',
      grant_type: 'authorization_code',
    });
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: form,
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || typeof tokens.refresh_token !== 'string') {
      console.error('Google authorization exchange failed:', tokens?.error || tokenResponse.status);
      return json({error: 'Google did not provide offline calendar access. Please retry and approve the requested access.'}, 400);
    }

    const key = await crypto.subtle.importKey('raw', decodeKey(encryptionKey), 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(tokens.refresh_token));
    const ciphertext = btoa(String.fromCharCode(...new Uint8Array(encrypted)));
    const ivText = btoa(String.fromCharCode(...iv));
    const admin = createClient(url, serviceKey, {auth: {persistSession: false, autoRefreshToken: false}});
    const {error: saveError} = await admin.from('calendar_connections').upsert({
      user_id: userData.user.id,
      refresh_token_ciphertext: ciphertext,
      refresh_token_iv: ivText,
      granted_scope: typeof tokens.scope === 'string' ? tokens.scope : '',
      updated_at: new Date().toISOString(),
    }, {onConflict: 'user_id'});
    if (saveError) {
      console.error('Could not store calendar connection:', saveError.message);
      return json({error: 'Could not securely save the Google Calendar connection.'}, 500);
    }
    return json({connected: true});
  } catch (error) {
    console.error('Calendar connection failed:', error instanceof Error ? error.message : 'unknown error');
    return json({error: 'Could not connect Google Calendar. Please try again.'}, 500);
  }
});
