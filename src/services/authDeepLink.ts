import {supabase} from '../config/supabase';
import {EMAIL_CONFIRMATION_REDIRECT} from '../config/authLinks';

/** Completes Supabase's email-confirmation return inside the installed app. */
export async function completeAuthCallback(url: string): Promise<boolean> {
  if (!url.startsWith(EMAIL_CONFIRMATION_REDIRECT)) return false;
  const parsed = new URL(url);
  const params = new URLSearchParams(parsed.hash.replace(/^#/, '') || parsed.search.replace(/^\?/, ''));
  const code = params.get('code');
  if (code) {
    const {error} = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) {
    const {error} = await supabase.auth.setSession({access_token: accessToken, refresh_token: refreshToken});
    if (error) throw error;
    return true;
  }
  const message = params.get('error_description') || params.get('error');
  if (message) throw new Error(decodeURIComponent(message.replace(/\+/g, ' ')));
  return false;
}
