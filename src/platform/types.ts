// Contracts for platform adapters. Screens call these; only /src/platform knows the platform.

export interface HapticsApi {
  light(): void;
  success(): void;
  selection(): void;
  /** Set complete and PRs. */
  strong(): void;
}

export type AlertPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface RestAlertsApi {
  /** Current permission for rest-end alerts. */
  permission(): Promise<AlertPermission>;
  requestPermission(): Promise<AlertPermission>;
  /** Tell the adapter the current rest (or null). It alerts at the end if the app is in the background. */
  sync(rest: { endsAt: number; label: string } | null): void;
}

export interface RestCueApi {
  /** Call on the tap that starts a rest (lets web audio play later). */
  unlock(): void;
  /** Rest ended while the app is in the foreground. */
  ended(opts: { tone: boolean }): void;
}

export interface PhotoApi {
  /** Whether this platform can take/pick photos in this phase. */
  canCapture: boolean;
  /** Opens the camera (default) or the photo library; resolves to a new photo id, or null if cancelled. */
  capture(source?: 'camera' | 'library'): Promise<string | null>;
  url(photoId: string, size: 'thumb' | 'detail'): Promise<string | null>;
  remove(photoId: string): Promise<void>;
  exportAll(ids: string[]): Promise<Record<string, { thumb: { mime: string; data: string }; detail: { mime: string; data: string } }>>;
  importAll(photos: Record<string, { thumb: { mime: string; data: string }; detail: { mime: string; data: string } }>): Promise<void>;
  clear(): Promise<void>;
}

export interface FilesApi {
  canExport: boolean;
  saveJson(filename: string, data: unknown): Promise<void>;
  openJson(): Promise<unknown | null>;
}

export interface InstallApi {
  isStandalone(): boolean;
  /** 'prompt' = the browser offers an install prompt; 'ios' = Share → Add to Home Screen; 'none' = not applicable. */
  mode(): 'prompt' | 'ios' | 'manual' | 'none';
  prompt(): Promise<boolean>;
  subscribe(cb: () => void): () => void;
}

export interface GoogleToken {
  accessToken: string;
  /** Epoch ms, with a safety margin. */
  expiresAt: number;
}

export interface GoogleAuthApi {
  /** false where Google sign-in isn't built yet (native until Phase 5). */
  available: boolean;
  preload(): Promise<void>;
  /** Whether automatic renewal can be set up here (web: the site's token helper is deployed and configured). */
  autoAvailable(): Promise<boolean>;
  /** Why it is or isn't available, in a word (shown on the backup card); null until checked. */
  autoStatus(): string | null;
  /** Whether this device can get new tokens without a tap (it holds a sealed refresh token). */
  autoRenews(): boolean;
  /** The current token if it's still valid (no popup). */
  validToken(): GoogleToken | null;
  /** The current token, or a renewed one without a tap when this device can (see autoRenews); else null. */
  silentToken(): Promise<GoogleToken | null>;
  /** Asks Google for a token. Call from a tap: it may open Google's popup. */
  requestToken(o: { hint?: string; chooseAccount?: boolean }): Promise<GoogleToken>;
  /** Drops the token (e.g. after a 401). */
  forgetToken(): void;
  /** Revokes the token. The backup in Drive stays. */
  signOut(): Promise<void>;
}
