// Google sign-in for Drive backup (web). The client ID is public by design (it identifies the app, it isn't a
// secret). The client secret is only in Vercel's environment (GOOGLE_CLIENT_SECRET, for api/google-token.ts),
// never in the repo or the app. Allowed origins are set on the client in Google Cloud.
export const GOOGLE_CLIENT_ID = '602459622930-h8864n8nr4npqbn3fo4l4d6hlp5pl328.apps.googleusercontent.com';

/** Drive: only the app's own hidden folder (never your other files). Email + openid: to show the account. */
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/drive.appdata', 'openid', 'https://www.googleapis.com/auth/userinfo.email'];
export const DRIVE_SCOPE = GOOGLE_SCOPES[0]!;
