// Google Drive backup: one file in the user's own Drive app folder, holding the same JSON as Export.
// - Backs up automatically ~20 s after changes while a Google token is valid (an hour after a sign-in or a
//   "Back up now" tap on the web: browsers get no refresh token). Otherwise it waits for a tap.
// - Skips the upload when the data hasn't changed since the last backup (fingerprint).
// - Sign-in state lives on this device (kv), never in the database, so it doesn't travel in backups.
import { useSyncExternalStore } from 'react';

import { getRepos, onDataChange, validateExport } from '@/db';
import { dataFingerprint } from '@/lib/backup';
import { drive, DriveError, type BackupInfo } from '@/platform/drive';
import { googleAuth } from '@/platform/googleAuth';
import { GoogleAuthError } from '@/platform/googleAuthError';
import { kv } from '@/platform/kv';

import { buildExportFile, restoreExportFile } from './exportFile';

const KEY = 'plus-ultra-cloud';
const AUTO_DELAY_MS = 20_000;

export interface CloudState {
  email: string | null;
  fileId: string | null;
  /** When this device last backed up or restored (epoch ms). */
  lastBackupAt: number | null;
  /** Fingerprint of the data at that moment. */
  fingerprint: string | null;
}

export interface BackupStatus extends CloudState {
  available: boolean;
  busy: 'signin' | 'backup' | 'restore' | 'delete' | null;
  error: string | null;
  /** Changes made since the last backup that are waiting for a tap (no valid token). */
  waiting: boolean;
}

const empty: CloudState = { email: null, fileId: null, lastBackupAt: null, fingerprint: null };

function load(): CloudState {
  try {
    return { ...empty, ...(JSON.parse(kv.get(KEY) ?? '{}') as Partial<CloudState>) };
  } catch {
    return empty;
  }
}

let state: BackupStatus = { ...load(), available: googleAuth.available, busy: null, error: null, waiting: false };
const listeners = new Set<() => void>();

function set(patch: Partial<BackupStatus>) {
  state = { ...state, ...patch };
  const { email, fileId, lastBackupAt, fingerprint } = state;
  kv.set(KEY, email ? JSON.stringify({ email, fileId, lastBackupAt, fingerprint }) : null);
  listeners.forEach((l) => l());
}

export const getBackupStatus = () => state;

export function useBackupStatus(): BackupStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    getBackupStatus,
    getBackupStatus,
  );
}

const message = (e: unknown) => (e instanceof GoogleAuthError || e instanceof DriveError ? e.message : 'Something went wrong. Try again.');

/** A token: the current one, or (from a tap) a new one for the signed-in account. */
async function token(interactive: boolean): Promise<string | null> {
  const valid = googleAuth.validToken();
  if (valid) return valid.accessToken;
  if (!interactive) return null;
  return (await googleAuth.requestToken({ hint: state.email ?? undefined })).accessToken;
}

/** Runs a Drive call; on an expired token, forgets it so the next tap asks again. */
async function withDrive<T>(interactive: boolean, run: (t: string) => Promise<T>): Promise<T | null> {
  const t = await token(interactive);
  if (!t) return null;
  try {
    return await run(t);
  } catch (e) {
    if (e instanceof DriveError && e.kind === 'auth') googleAuth.forgetToken();
    throw e;
  }
}

/** The current data's fingerprint (tables only; cheap enough to run after a workout or on opening Train). */
export function currentFingerprint(): string {
  return dataFingerprint(getRepos().data.exportTables() as unknown as Record<string, unknown[]>);
}

/** Whether there are changes since this device's last backup. */
export const hasUnbackedChanges = () => !!state.email && currentFingerprint() !== state.fingerprint;

/**
 * Sign in (from a tap). Returns the backup already in Drive, if any, so the caller can offer to restore it
 * (on a new phone, or a browser that lost its data).
 */
export async function signIn(): Promise<BackupInfo | null> {
  set({ busy: 'signin', error: null });
  try {
    const t = (await googleAuth.requestToken({ chooseAccount: true })).accessToken;
    const [email, existing] = await Promise.all([drive.email(t), drive.find(t)]);
    const sameAccount = email === state.email;
    set({ email, fileId: existing?.id ?? null, ...(sameAccount ? {} : { lastBackupAt: null, fingerprint: null }), busy: null });
    return existing;
  } catch (e) {
    set({ busy: null, error: e instanceof GoogleAuthError && e.kind === 'cancelled' ? null : message(e) });
    return null;
  }
}

/**
 * Backs up now. `interactive` (from a tap) may open Google's popup for a fresh token and uploads even if
 * nothing changed; automatic backups only run with a valid token and only when something changed.
 * Returns true when the data is backed up.
 */
let inflight: Promise<boolean> | null = null;
export function backupNow(o: { interactive: boolean }): Promise<boolean> {
  // One upload at a time: a second call while one runs waits for it.
  inflight ??= runBackup(o).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function runBackup({ interactive }: { interactive: boolean }): Promise<boolean> {
  if (!state.email || (state.busy && state.busy !== 'backup')) return false;
  const repos = getRepos();
  const fingerprint = currentFingerprint();
  if (!interactive && fingerprint === state.fingerprint) return true;
  set({ busy: interactive ? 'backup' : state.busy, error: interactive ? null : state.error });
  try {
    const result = await withDrive(interactive, async (t) => {
      const content = JSON.stringify(await buildExportFile(repos));
      try {
        return await drive.upload(t, state.fileId, content);
      } catch (e) {
        // The file was deleted in Drive (or by another device): create it again.
        if (e instanceof DriveError && e.kind === 'missing' && state.fileId) return drive.upload(t, null, content);
        throw e;
      }
    });
    if (!result) {
      set({ busy: null, waiting: true });
      return false;
    }
    set({ fileId: result.id, lastBackupAt: Date.now(), fingerprint, busy: null, error: null, waiting: false });
    return true;
  } catch (e) {
    set({ busy: null, error: message(e), waiting: true });
    return false;
  }
}

/** Replaces everything on this device with the Drive backup (from a tap). */
export async function restoreFromDrive(): Promise<boolean> {
  if (!state.email) return false;
  set({ busy: 'restore', error: null });
  try {
    const done = await withDrive(true, async (t) => {
      const found = await drive.find(t);
      if (!found) throw new DriveError('missing');
      const file = validateExport(await drive.download(t, found.id));
      await restoreExportFile(getRepos(), file);
      return found;
    });
    if (!done) throw new DriveError('auth');
    set({ fileId: done.id, lastBackupAt: Date.parse(done.modifiedTime) || Date.now(), fingerprint: currentFingerprint(), busy: null, waiting: false });
    return true;
  } catch (e) {
    set({ busy: null, error: e instanceof Error && !(e instanceof DriveError) && !(e instanceof GoogleAuthError) ? `Restore failed: ${e.message}` : message(e) });
    return false;
  }
}

/** Deletes the backup from Drive (from a tap). Stays signed in. */
export async function deleteBackup(): Promise<boolean> {
  if (!state.email) return false;
  set({ busy: 'delete', error: null });
  try {
    await withDrive(true, async (t) => {
      const id = state.fileId ?? (await drive.find(t))?.id;
      if (id) await drive.remove(t, id).catch((e) => (e instanceof DriveError && e.kind === 'missing' ? undefined : Promise.reject(e)));
    });
    set({ fileId: null, lastBackupAt: null, fingerprint: null, busy: null });
    return true;
  } catch (e) {
    set({ busy: null, error: message(e) });
    return false;
  }
}

/** Signs out on this device. The backup stays in Drive. */
export async function signOut() {
  await googleAuth.signOut().catch(() => undefined);
  state = { ...state, ...empty, busy: null, error: null, waiting: false };
  set({});
}

export const clearBackupError = () => set({ error: null });

let started = false;
/** Automatic backups: after changes, when signed in and a token is still valid. Call once at startup. */
export function startAutoBackup() {
  if (started || !googleAuth.available) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  onDataChange(() => {
    if (!state.email) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (googleAuth.validToken()) void backupNow({ interactive: false });
      else if (hasUnbackedChanges()) set({ waiting: true });
    }, AUTO_DELAY_MS);
  });
}
