// Native Google sign-in comes with the native builds (Phase 5), where tokens can refresh in the background.
import type { GoogleAuthApi } from './types';
import { GoogleAuthError } from './googleAuthError';

export const googleAuth: GoogleAuthApi = {
  available: false,
  preload: async () => undefined,
  autoAvailable: async () => false,
  autoStatus: () => null,
  autoRenews: () => false,
  validToken: () => null,
  silentToken: async () => null,
  requestToken: async () => {
    throw new GoogleAuthError('unavailable');
  },
  forgetToken: () => undefined,
  signOut: async () => undefined,
};
