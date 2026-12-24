/**
 * Public OAuth client IDs used by Android Google Sign-In.
 * Paste only the `client_id` values from your Android and Web OAuth JSON files.
 * Never put the Web client secret in this file or in the mobile app.
 */
export const GOOGLE_ANDROID_CLIENT_ID = '576123976464-neog074cpdv1d9pe0aq6pkbqv4jte6m1.apps.googleusercontent.com';
export const GOOGLE_WEB_CLIENT_ID = '576123976464-8vmb131mvot4dm7dm4v5tn3o17c4cbr8.apps.googleusercontent.com';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';

export const isGoogleCalendarConfigured = (): boolean =>
  GOOGLE_ANDROID_CLIENT_ID.endsWith('.apps.googleusercontent.com') &&
  GOOGLE_WEB_CLIENT_ID.endsWith('.apps.googleusercontent.com');
