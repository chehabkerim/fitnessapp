import { dataFingerprint, formatBackupTime, multipartBody, shouldRemind, REMIND_AFTER_MS } from './backup';

describe('backup', () => {
  it('fingerprints the data, ignoring per-device app state and key order', () => {
    const base = { workouts: [{ id: 1 }], sets: [], app_state: [{ restEndsAt: 1 }] };
    expect(dataFingerprint(base)).toBe(dataFingerprint({ sets: [], workouts: [{ id: 1 }], app_state: [{ restEndsAt: 99 }] }));
    expect(dataFingerprint(base)).not.toBe(dataFingerprint({ ...base, workouts: [{ id: 2 }] }));
  });

  it('reminds only when signed in, with changes, and the last backup is over a day old', () => {
    const now = 10 * REMIND_AFTER_MS;
    expect(shouldRemind({ signedIn: true, changed: true, lastBackupAt: null, now })).toBe(true);
    expect(shouldRemind({ signedIn: true, changed: true, lastBackupAt: now - REMIND_AFTER_MS - 1, now })).toBe(true);
    expect(shouldRemind({ signedIn: true, changed: true, lastBackupAt: now - 1000, now })).toBe(false);
    expect(shouldRemind({ signedIn: true, changed: false, lastBackupAt: null, now })).toBe(false);
    expect(shouldRemind({ signedIn: false, changed: true, lastBackupAt: null, now })).toBe(false);
  });

  it('builds a multipart upload body', () => {
    const body = multipartBody({ name: 'f.json', parents: ['appDataFolder'] }, '{"a":1}', 'XX');
    expect(body).toBe('--XX\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"f.json","parents":["appDataFolder"]}\r\n--XX\r\nContent-Type: application/json\r\n\r\n{"a":1}\r\n--XX--\r\n');
  });

  it('formats when the last backup was', () => {
    const now = new Date(2026, 11, 8, 19, 30).getTime();
    expect(formatBackupTime(now - 10_000, now)).toBe('just now');
    expect(formatBackupTime(now - 12 * 60_000, now)).toBe('12 min ago');
    expect(formatBackupTime(new Date(2026, 11, 8, 9, 5).getTime(), now)).toBe('today 09:05');
    expect(formatBackupTime(new Date(2026, 11, 7, 18, 4).getTime(), now)).toBe('yesterday 18:04');
    expect(formatBackupTime(new Date(2026, 11, 3, 18, 4).getTime(), now)).toBe('3 Dec 2026');
  });
});
