import Constants from 'expo-constants';

// Open Food Facts asks apps to identify themselves with a User-Agent ("AppName/Version").
export const appHeaders: Record<string, string> = { 'User-Agent': `PlusUltra/${Constants.expoConfig?.version ?? '1.0'}` };
