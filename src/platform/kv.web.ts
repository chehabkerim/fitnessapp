// Small per-device settings that must not travel in backups (localStorage; may be unavailable).
export const kv = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // private mode / blocked storage: the value just isn't remembered
    }
  },
};
