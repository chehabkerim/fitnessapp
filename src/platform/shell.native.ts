import * as SystemUI from 'expo-system-ui';

export function applyShellColors(bg: string, _focus?: string) {
  void SystemUI.setBackgroundColorAsync(bg).catch(() => {});
}

/** Native app icons come from app.config (switchable icons are a native-build feature). */
export function applyShellIcons(_scheme: string) {}

export function registerServiceWorker() {}

export const hasHover = () => false;
