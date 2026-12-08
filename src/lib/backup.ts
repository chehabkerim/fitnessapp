// Drive backup logic (pure). One file in the user's own Drive app folder holds the same JSON as "Export".
export const BACKUP_FILE_NAME = 'plus-ultra-backup.json';
/** Remind to back up when signed in, changes aren't backed up, and the last backup is older than this. */
export const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;
/** Uploads above this size use Drive's resumable upload (multipart is limited to 5 MB). */
export const MULTIPART_LIMIT = 4.5 * 1024 * 1024;

/**
 * A fingerprint of the logged data, to skip uploading when nothing changed. app_state is left out: it holds
 * per-device bookkeeping (rest timer, notices) that isn't worth a backup on its own.
 */
export function dataFingerprint(tables: Record<string, unknown[]>): string {
  const keys = Object.keys(tables).filter((k) => k !== 'app_state').sort();
  const text = JSON.stringify(keys.map((k) => [k, tables[k]]));
  // Two FNV-1a passes with different seeds: 64 bits, plenty to tell versions apart.
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 13);
  }
  return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}:${text.length}`;
}

export function shouldRemind(s: { signedIn: boolean; lastBackupAt: number | null; changed: boolean; now: number }): boolean {
  if (!s.signedIn || !s.changed) return false;
  return s.lastBackupAt == null || s.now - s.lastBackupAt > REMIND_AFTER_MS;
}

/** A multipart/related body for Drive's multipart upload: metadata, then the file. */
export function multipartBody(metadata: object, content: string, boundary: string): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/** "just now", "12 min ago", "today 18:04", "yesterday 09:12", "3 Dec 2026". */
export function formatBackupTime(at: number, now: number): string {
  const diff = now - at;
  if (diff < 60_000) return 'just now';
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} min ago`;
  const d = new Date(at);
  const n = new Date(now);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = (x: Date, y: Date) => x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  if (sameDay(d, n)) return `today ${hm}`;
  const y = new Date(n);
  y.setDate(n.getDate() - 1);
  if (sameDay(d, y)) return `yesterday ${hm}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
