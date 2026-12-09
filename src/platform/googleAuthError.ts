export type GoogleAuthErrorKind = 'cancelled' | 'popup' | 'scope' | 'offline' | 'unavailable' | 'failed' | 'again';

const MESSAGES: Record<GoogleAuthErrorKind, string> = {
  cancelled: 'Sign-in was cancelled.',
  popup: 'Your browser blocked Google’s sign-in window. Allow pop-ups for this site and try again.',
  scope: 'Plus Ultra needs access to its own Drive folder to back up. Sign in again and leave that box ticked.',
  offline: 'Couldn’t reach Google. Check your connection and try again.',
  unavailable: 'Google sign-in isn’t available here yet.',
  failed: 'Google sign-in didn’t work. Try again.',
  again: 'Almost there: Google needs you to confirm once more. Tap the button again.',
};

export class GoogleAuthError extends Error {
  constructor(public kind: GoogleAuthErrorKind) {
    super(MESSAGES[kind]);
  }
}
