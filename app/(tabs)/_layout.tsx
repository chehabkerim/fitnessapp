import { usePathname, useRouter } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { forwardRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, type IconName } from '@/components';
import { FEATURES } from '@/config/features';
import { useLive } from '@/db';
import { useNow } from '@/hooks/useNow';
import { formatElapsed } from '@/lib/format';
import { fonts, layout, radius, space, useTheme } from '@/theme';

type Href = '/' | '/food' | '/progress' | '/workouts' | '/history' | '/exercises' | '/profile' | '/settings';
/** `alsoFor`: hidden tabs that light this one up (the library belongs to Train, Settings to Profile). */
const TABS: { name: string; href: Href; label: string; icon: IconName; visible: boolean; alsoFor?: string[] }[] = [
  { name: 'index', href: '/', label: 'Home', icon: 'home', visible: true, alsoFor: ['/profile', '/settings'] },
  { name: 'workouts', href: '/workouts', label: 'Train', icon: 'train', visible: true, alsoFor: ['/exercises'] },
  { name: 'food', href: '/food', label: 'Food', icon: 'food', visible: FEATURES.food },
  { name: 'history', href: '/history', label: 'History', icon: 'history', visible: true },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'progress', visible: FEATURES.progress },
  // Five labelled tabs is the most that fits a phone. Profile (and Settings inside it) opens from your photo on
  // Home; the exercise library from Train and Profile.
  { name: 'profile', href: '/profile', label: 'Profile', icon: 'profile', visible: false },
  { name: 'exercises', href: '/exercises', label: 'Exercises', icon: 'list', visible: false },
  { name: 'settings', href: '/settings', label: 'Settings', icon: 'settings', visible: false },
];

export default function TabsLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  return (
    <Tabs style={[styles.fill, { backgroundColor: c.bg }]}>
      <TabSlot style={styles.fill} />
      <ActiveWorkoutBar />
      {/* A floating pill above the home indicator. */}
      <TabList style={[styles.tabBar, { backgroundColor: c.raised, borderColor: c.line, marginBottom: Math.max(insets.bottom, space.sm) }]}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <TabButton label={t.label} icon={t.icon} hidden={!t.visible} lit={!!t.alsoFor?.some((p) => path.startsWith(p))} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}

const TabButton = forwardRef<View, TabTriggerSlotProps & { label: string; icon: IconName; hidden: boolean; lit: boolean }>(function TabButton(
  { label, icon, isFocused: focused, hidden, lit, ...props },
  ref,
) {
  const { c } = useTheme();
  if (hidden) return <View ref={ref} style={styles.hidden} />;
  const isFocused = focused || lit;
  const color = isFocused ? c.accentText : c.muted;
  return (
    <Pressable ref={ref} {...props} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: !!isFocused }} aria-selected={!!isFocused} style={styles.tab}>
      <Icon name={icon} size={24} color={isFocused ? c.accent : c.muted} strokeWidth={isFocused ? 2 : 1.5} />
      <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
  );
});

/** Slim bar above the tabs while a workout is minimised (Train shows a full Resume card instead). */
function ActiveWorkoutBar() {
  const { c } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const active = useLive((r) => r.workouts.active());
  const now = useNow(1000, !!active);
  if (!active || path === '/workouts') return null;
  const name = active.name ?? 'Workout';
  const elapsed = formatElapsed(active.startedAt, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Return to ${name}, ${elapsed} elapsed`}
      onPress={() => router.push('/workout/active')}
      style={(s) => [styles.activeBar, { backgroundColor: c.surface, borderColor: c.second, opacity: s.pressed ? 0.85 : 1 }]}
    >
      <Text variant="overline" color="accentText" style={styles.fill} numberOfLines={1}>
        {name}
      </Text>
      <Text style={{ fontFamily: fonts.cond700, fontSize: 20, color: c.ink }} numeric>
        {elapsed}
      </Text>
      <Icon name="up" size={20} color={c.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  activeBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingHorizontal: space.md, marginHorizontal: space.sm, marginBottom: space.xs, borderWidth: 1.5, borderRadius: radius.md },
  fill: { flex: 1 },
  tabBar: { flexDirection: 'row', marginHorizontal: space.sm, marginTop: space.xs, borderRadius: 30, borderWidth: 1, paddingHorizontal: space.xxs, paddingVertical: 4 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: layout.minTap + 8, gap: 3 },
  label: { fontFamily: fonts.bodyBold, fontSize: 10, lineHeight: 13, letterSpacing: 0.9, textTransform: 'uppercase' },
  hidden: { display: 'none' },
});
