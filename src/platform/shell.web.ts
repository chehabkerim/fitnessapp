// Web shell integration: page colours follow the theme, and the service worker is registered in production.
/** Page background, focus ring and `theme-color` for the active colour scheme. Always dark. */
export function applyShellColors(bg: string, focus?: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.colorScheme = 'dark';
  document.documentElement.style.setProperty('--pu-bg', bg);
  if (focus) document.documentElement.style.setProperty('--pu-focus', focus);
  document.documentElement.style.backgroundColor = bg;
  document.body.style.backgroundColor = bg;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
}

/**
 * Icons for the active colour scheme: the home-screen icon (iOS reads apple-touch-icon, Android the manifest)
 * and the browser-tab icon. Phones take the icon when the app is added to the home screen, so the scheme picked
 * then decides the installed icon. Files come from scripts/make-icons.mjs; Neon's are the defaults in +html.tsx.
 */
export function applyShellIcons(scheme: string) {
  if (typeof document === 'undefined') return;
  const dir = scheme === 'neon' ? '/icons' : `/icons/${scheme}`;
  const set = (rel: string, href: string) => document.querySelectorAll(`link[rel="${rel}"]`).forEach((l) => l.setAttribute('href', href));
  set('apple-touch-icon', `${dir}/apple-touch-icon.png`);
  set('icon', scheme === 'neon' ? '/favicon.png' : `${dir}/favicon.png`);
  set('manifest', scheme === 'neon' ? '/manifest.webmanifest' : `/manifests/${scheme}.webmanifest`);
}

export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
  const register = () => void navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/** Web supports hover affordances. */
export const hasHover = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches;
