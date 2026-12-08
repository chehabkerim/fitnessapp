// Native: in memory until the native builds (Phase 5) need persistent per-device settings.
const mem = new Map<string, string>();
export const kv = {
  get: (key: string): string | null => mem.get(key) ?? null,
  set(key: string, value: string | null) {
    if (value == null) mem.delete(key);
    else mem.set(key, value);
  },
};
