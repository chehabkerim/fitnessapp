// The top of Home: this week as seven circles with a flame on every day you logged something, and the day streak
// (days in a row with a workout, food or a weigh-in). A filled circle means you trained that day; a ringed flame
// means you logged food or your weight. Today is ringed in the accent until you log; planned days are dashed.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components';
import { useLive } from '@/db';
import { addDays, weekStart } from '@/lib/dates';
import { formatFullDate } from '@/lib/format';
import { calendarDay, type CalendarDay } from '@/lib/schedule';
import { bestDayStreak, dayStreak, streakMessage } from '@/lib/streak';
import { fonts, layout, space, useTheme } from '@/theme';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// A flame with a side tongue and an inner cut-out, so it reads as fire (not a drop) down to 18px.
const FLAME = 'M12 2.2 C12.6 5.6 10.6 7.6 9 9.6 C7.5 11.5 6 13.4 6 16 C6 19.3 8.7 22 12 22 C15.3 22 18 19.3 18 16 C18 13.6 16.9 11.6 15.6 10 C15.3 11.6 14.4 12.7 13.2 13 C14.1 9.6 13.4 5.4 12 2.2 Z M12 14.4 C13.2 15.6 14 16.7 14 18 C14 19.2 13.1 20.1 12 20.1 C10.9 20.1 10 19.2 10 18 C10 16.7 10.8 15.6 12 14.4 Z';

function Flame({ size, fill, stroke }: { size: number; fill: string; stroke: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={FLAME} fill={fill} fillRule="evenodd" stroke={stroke} strokeWidth={fill === 'none' ? 1.5 : 0.6} strokeLinejoin="round" />
    </Svg>
  );
}

interface Logged {
  food: boolean;
  weight: boolean;
}

export function StreakBar({ workoutDates, today }: { workoutDates: string[]; today: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const versions = useLive((r) => r.schedule.versions());
  const foodDates = useLive((r) => r.diary.datesWithEntries('0000-01-01', today), [today]);
  const weightDates = useLive((r) => r.weight.all().map((e) => e.date));

  const workoutsByDate = new Map<string, number>();
  for (const d of workoutDates) workoutsByDate.set(d, (workoutsByDate.get(d) ?? 0) + 1);
  const food = new Set(foodDates);
  const weight = new Set(weightDates);
  const input = { versions, workoutsByDate, foodDates: food, today };
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => calendarDay(addDays(start, i), input));

  const all = [...workoutDates, ...foodDates, ...weightDates];
  const streak = dayStreak(all, today);
  const best = bestDayStreak(all.filter((d) => d <= today));
  const lit = streak.days > 0;
  const message = streakMessage(streak);
  const describe = (d: CalendarDay) => {
    const parts = [d.workouts ? 'workout' : '', food.has(d.date) ? 'food' : '', weight.has(d.date) ? 'weight' : ''].filter(Boolean);
    const what = parts.length ? `logged ${parts.join(', ')}` : d.date > today ? (d.planned.length ? `planned: ${d.planned.join(', ')}` : 'nothing planned') : 'nothing logged';
    return `${formatFullDate(d.date).split(' ')[0]}${d.today ? ' (today)' : ''}: ${what}`;
  };
  const label = `Day streak: ${streak.days} ${streak.days === 1 ? 'day' : 'days'} in a row with something logged${best > streak.days ? `, best ${best}` : ''}. ${message} This week: ${days.map(describe).join('; ')}. Open calendar`;

  return (
    <Pressable onPress={() => router.push('/history')} accessibilityRole="button" accessibilityLabel={label} style={(s) => [styles.wrap, { opacity: s.pressed ? 0.8 : 1 }]}>
      <View style={styles.row}>
        <View style={styles.days}>
          {days.map((d, i) => (
            <DayCircle key={d.date} day={d} letter={LETTERS[i]!} logged={{ food: food.has(d.date), weight: weight.has(d.date) }} />
          ))}
        </View>
        <View style={[styles.divider, { backgroundColor: c.line }]} />
        <View style={styles.flame}>
          <Flame size={34} fill={lit ? c.accent : 'none'} stroke={lit ? c.accent : c.muted} />
          <View style={[styles.count, { backgroundColor: c.bg, borderColor: lit ? c.accent : c.outline }]}>
            <Text style={[styles.countText, { color: lit ? c.ink : c.muted }]} numeric>
              {streak.days}
            </Text>
          </View>
        </View>
      </View>
      <Text variant="caption" color="listText" numberOfLines={2} style={styles.message}>
        {message}
      </Text>
    </Pressable>
  );
}

function DayCircle({ day, letter, logged }: { day: CalendarDay; letter: string; logged: Logged }) {
  const { c } = useTheme();
  const trained = day.workouts > 0;
  const loggedOnly = !trained && (logged.food || logged.weight);
  const ring = trained
    ? { backgroundColor: c.tick, borderColor: c.tick, borderWidth: 2 }
    : loggedOnly
      ? { borderColor: c.accent, borderWidth: day.today ? 2 : 1.5 }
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
      <View style={[styles.circle, ring]}>
        {trained ? (
          <Flame size={23} fill={c.onTick} stroke={c.onTick} />
        ) : loggedOnly ? (
          <Flame size={21} fill={c.accent} stroke={c.accent} />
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
