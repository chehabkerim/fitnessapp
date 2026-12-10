// The top of Home: this week as seven circles (a tick for days you trained, today ringed in the accent, planned
// days dashed) and the weekly streak, a flame with the number of weeks in a row with 2+ workouts.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, Text } from '@/components';
import { useLive } from '@/db';
import { describeDay } from '@/features/history/Calendar';
import { addDays, weekStart } from '@/lib/dates';
import { formatFullDate } from '@/lib/format';
import { calendarDay, type CalendarDay } from '@/lib/schedule';
import { nextStreakBadge, streakMessage, weekStreak } from '@/lib/streak';
import { fonts, layout, space, useTheme } from '@/theme';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FLAME = 'M12 2.5 C14.8 6.3 18.5 8.7 18.5 13.8 C18.5 18 15.6 21.5 12 21.5 C8.4 21.5 5.5 18 5.5 13.8 C5.5 10.7 7.1 8.6 9.2 6.6 C9.2 9.5 10.5 11.4 12 11.4 C10.8 8.6 10.9 5.4 12 2.5 Z';

export function StreakBar({ workoutDates, today }: { workoutDates: string[]; today: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const versions = useLive((r) => r.schedule.versions());
  const workoutsByDate = new Map<string, number>();
  for (const d of workoutDates) workoutsByDate.set(d, (workoutsByDate.get(d) ?? 0) + 1);
  const input = { versions, workoutsByDate, foodDates: new Set<string>(), today };
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => calendarDay(addDays(start, i), input));
  const streak = weekStreak(workoutDates, today);
  const badge = nextStreakBadge(streak.weeks);
  const lit = streak.weeks > 0;
  const message = streakMessage(streak);
  const weekLabel = days.map((d) => `${formatFullDate(d.date).split(' ')[0]}${d.today ? ' (today)' : ''}: ${describeDay(d) || 'rest'}`).join('; ');

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          onPress={() => router.push('/history')}
          accessibilityRole="button"
          accessibilityLabel={`This week. ${weekLabel}. Open calendar`}
          style={(s) => [styles.days, { opacity: s.pressed ? 0.7 : 1 }]}
        >
          {days.map((d, i) => (
            <DayCircle key={d.date} day={d} letter={LETTERS[i]!} />
          ))}
        </Pressable>
        <View style={[styles.divider, { backgroundColor: c.line }]} />
        <Pressable
          onPress={() => router.push(`/badges/detail?id=${badge.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`Weekly streak: ${streak.weeks} ${streak.weeks === 1 ? 'week' : 'weeks'} in a row with 2 or more workouts. ${message} Open ${badge.name} badge`}
          style={(s) => [styles.flame, { opacity: s.pressed ? 0.7 : 1 }]}
        >
          <Svg width={34} height={34} viewBox="0 0 24 24">
            <Path d={FLAME} fill={lit ? c.accent : 'none'} stroke={lit ? c.accent : c.muted} strokeWidth={1.5} strokeLinejoin="round" />
          </Svg>
          <View style={[styles.count, { backgroundColor: c.bg, borderColor: lit ? c.accent : c.outline }]}>
            <Text style={[styles.countText, { color: lit ? c.ink : c.muted }]} numeric>
              {streak.weeks}
            </Text>
          </View>
        </Pressable>
      </View>
      <Text variant="caption" color="listText" numberOfLines={2} style={styles.message}>
        {message}
      </Text>
    </View>
  );
}

function DayCircle({ day, letter }: { day: CalendarDay; letter: string }) {
  const { c } = useTheme();
  const trained = day.kind === 'trained';
  const border = trained
    ? { backgroundColor: c.tick, borderColor: c.tick, borderWidth: 2 }
    : day.today
      ? { borderColor: c.accent, borderWidth: 2, borderStyle: day.kind === 'planned' ? ('dashed' as const) : ('solid' as const) }
      : day.kind === 'planned'
        ? { borderColor: c.accent, borderWidth: 1.5, borderStyle: 'dashed' as const }
        : { borderColor: day.kind === 'missed' ? c.outline : c.line, borderWidth: 1.5 };
  return (
    <View style={styles.day}>
      <Text variant="overline" style={{ color: day.today ? c.accentText : c.muted }}>
        {letter}
      </Text>
      <View style={[styles.circle, border]}>
        {trained ? (
          <Icon name="check" size={18} color={c.onTick} strokeWidth={2.5} />
        ) : (
          <Text style={[styles.num, { color: day.today ? c.ink : c.muted }]} numeric>
            {Number(day.date.slice(8))}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space.md, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  days: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: layout.minTap },
  day: { alignItems: 'center', gap: 6, flex: 1 },
  circle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: fonts.cond700, fontSize: 15, lineHeight: 18 },
  divider: { width: 1, alignSelf: 'stretch', marginVertical: 4 },
  flame: { width: 56, minHeight: layout.minTap, alignItems: 'center', justifyContent: 'center' },
  count: { marginTop: -12, minWidth: 26, height: 22, paddingHorizontal: 5, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: fonts.cond800i, fontSize: 15, lineHeight: 18 },
  message: { marginTop: 2 },
});
