// Google Drive client for the backup file in the app's hidden app folder (same on web and native).
import { BACKUP_FILE_NAME, MULTIPART_LIMIT, multipartBody } from '../lib/backup';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FIELDS = 'id,modifiedTime,size';

export type DriveErrorKind = 'auth' | 'api_disabled' | 'quota' | 'missing' | 'offline' | 'server';

const MESSAGES: Record<DriveErrorKind, string> = {
  auth: 'Your Google sign-in has expired. Tap Back up now to continue.',
  api_disabled: 'Google Drive isn’t switched on for this app yet (the Drive API is disabled in Google Cloud).',
  quota: 'Your Google Drive is full, so the backup couldn’t be saved.',
  missing: 'The backup is no longer in your Google Drive.',
  offline: 'No connection. Your data is safe on this device; it backs up when you’re online.',
  server: 'Google Drive had a problem. Try again in a moment.',
};

export class DriveError extends Error {
  constructor(public kind: DriveErrorKind) {
    super(MESSAGES[kind]);
  }
}

export interface BackupInfo {
  id: string;
  modifiedTime: string;
  size: number | null;
}

async function call(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) } });
  } catch {
    throw new DriveError('offline');
  }
  if (res.ok) return res;
  if (res.status === 401) throw new DriveError('auth');
  if (res.status === 404) throw new DriveError('missing');
  if (res.status === 403) {
    const body = await res.text().catch(() => '');
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(body)) throw new DriveError('api_disabled');
    if (/storageQuotaExceeded|quotaExceeded/i.test(body)) throw new DriveError('quota');
    throw new DriveError('auth');
  }
  throw new DriveError('server');
}

const info = (f: { id: string; modifiedTime: string; size?: string | number }): BackupInfo => ({ id: f.id, modifiedTime: f.modifiedTime, size: f.size == null ? null : Number(f.size) });

export const drive = {
  /** The signed-in account's email. */
  async email(token: string): Promise<string | null> {
    const res = await call('https://www.googleapis.com/oauth2/v3/userinfo', token);
    const body = (await res.json()) as { email?: string };
    return body.email ?? null;
  },

  /** The backup file, if there is one (the newest, should there ever be two). */
  async find(token: string): Promise<BackupInfo | null> {
    const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
    const res = await call(`${API}/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=5&fields=files(${FIELDS})`, token);
    const body = (await res.json()) as { files?: { id: string; modifiedTime: string; size?: string }[] };
    const f = body.files?.[0];
    return f ? info(f) : null;
  },

  /** Writes the backup: updates the existing file (fileId) or creates it in the app folder. */
  async upload(token: string, fileId: string | null, content: string): Promise<BackupInfo> {
    const target = fileId ? `${UPLOAD}/files/${encodeURIComponent(fileId)}` : `${UPLOAD}/files`;
    const method = fileId ? 'PATCH' : 'POST';
    const metadata = fileId ? {} : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };
    if (content.length <= MULTIPART_LIMIT) {
      const boundary = `plusultra${Math.random().toString(36).slice(2)}`;
      const res = await call(`${target}?uploadType=multipart&fields=${FIELDS}`, token, {
        method,
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartBody(metadata, content, boundary),
      });
      return info(await res.json());
    }
    // Large (photos): resumable upload, in one request after the session is opened.
    const start = await call(`${target}?uploadType=resumable&fields=${FIELDS}`, token, {
      method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    });
    const session = start.headers.get('Location');
    if (!session) throw new DriveError('server');
    const res = await call(session, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: content });
    return info(await res.json());
  },

  async download(token: string, fileId: string): Promise<unknown> {
    const res = await call(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, token);
    try {
      return await res.json();
    } catch {
      throw new DriveError('server');
    }
  },

  async remove(token: string, fileId: string): Promise<void> {
    await call(`${API}/files/${encodeURIComponent(fileId)}`, token, { method: 'DELETE' });
  },
};
