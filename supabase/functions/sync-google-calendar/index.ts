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
function decodeBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}
function decodeKey(value: string): Uint8Array {
  const bytes = decodeBase64(value);
  if (bytes.length !== 32) throw new Error('Invalid encryption key.');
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
    return json({error: 'Calendar sync is not configured.'}, 500);
  }

  try {
    const authClient = createClient(url, anonKey, {global: {headers: {Authorization: authorization}}, auth: {persistSession: false}});
    const {data: userData, error: authError} = await authClient.auth.getUser();
    if (authError || !userData.user) return json({error: 'Sign in again to sync Google Calendar.'}, 401);
    const admin = createClient(url, serviceKey, {auth: {persistSession: false, autoRefreshToken: false}});
    const {data: connection, error: connectionError} = await admin.from('calendar_connections')
      .select('refresh_token_ciphertext,refresh_token_iv').eq('user_id', userData.user.id).maybeSingle();
    if (connectionError || !connection) return json({error: 'Connect Google Calendar first.'}, 404);

    const key = await crypto.subtle.importKey('raw', decodeKey(encryptionKey), 'AES-GCM', false, ['decrypt']);
    const refreshToken = new TextDecoder().decode(await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: decodeBase64(connection.refresh_token_iv)},
      key,
      decodeBase64(connection.refresh_token_ciphertext),
    ));
    const tokenForm = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const refreshed = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: tokenForm,
    });
    const tokenBody = await refreshed.json();
    if (!refreshed.ok || typeof tokenBody.access_token !== 'string') {
      console.error('Google token refresh failed:', tokenBody?.error || refreshed.status);
      return json({error: 'Google access expired or was revoked. Disconnect and reconnect Google Calendar.'}, 401);
    }

    const timeMin = new Date().toISOString();
    const events: unknown[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const params = new URLSearchParams({
        singleEvents: 'true', orderBy: 'startTime', timeMin, maxResults: '2500',
        fields: 'nextPageToken,items(id,status,summary,location,start(dateTime,date),end(dateTime,date))',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
        headers: {Authorization: `Bearer ${tokenBody.access_token}`},
      });
      const eventBody = await response.json();
      if (!response.ok) {
        console.error('Google Calendar events request failed:', eventBody?.error?.code || response.status);
        return json({error: 'Could not read events from Google Calendar.'}, 502);
      }
      if (Array.isArray(eventBody.items)) events.push(...eventBody.items);
      pageToken = typeof eventBody.nextPageToken === 'string' ? eventBody.nextPageToken : undefined;
      if (!pageToken) break;
    }
    return json({events});
  } catch (error) {
    console.error('Calendar sync failed:', error instanceof Error ? error.message : 'unknown error');
    return json({error: 'Could not sync Google Calendar. Please try again.'}, 500);
  }
});
