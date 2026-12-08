import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, IconButton, Text } from '@/components';
import { useLive } from '@/db';
import { formatFullDate, formatMonth } from '@/lib/format';
import { addMonths, calendarMonth, monthSummary, type CalendarDay } from '@/lib/schedule';
import { fonts, space, useTheme } from '@/theme';

const HEAD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const RING = 40;

/** What a day was, in words: the cell's accessible name and the day screen's status. */
export function describeDay(d: CalendarDay): string {
  const parts: string[] = [];
  if (d.kind === 'trained') parts.push(d.workouts === 1 ? 'trained' : `trained, ${d.workouts} workouts`);
  else if (d.kind === 'missed') parts.push('missed');
  if (d.planned.length) parts.push(`planned: ${d.planned.join(', ')}`);
  if (d.food) parts.push('food logged');
  return parts.join('; ');
}

/** Month view at the top of History: trained, missed and planned days, and days with food logged. Tap a day to open it. */
export function Calendar({ workoutsByDate, today }: { workoutsByDate: Map<string, number>; today: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const [month, setMonth] = useState(today.slice(0, 7));
  const versions = useLive((r) => r.schedule.versions());
  const foodDates = useLive((r) => r.diary.datesWithEntries(`${month}-01`, `${month}-31`), [month]);
  const days = calendarMonth(month, { versions, workoutsByDate, foodDates: new Set(foodDates), today });
  const sum = monthSummary(days, today);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const thisMonth = today.slice(0, 7);

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <IconButton icon="back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
        <Pressable onPress={() => setMonth(thisMonth)} accessibilityRole="button" accessibilityLabel={`${formatMonth(month, true)}. Go to this month`} style={styles.title}>
          <Text variant="heading" align="center" accessibilityRole="header">
            {formatMonth(month, true)}
          </Text>
        </Pressable>
        <IconButton icon="forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} disabled={month >= addMonths(thisMonth, 3)} />
      </View>
      <Text variant="caption" color="muted" align="center" style={styles.summary}>
        {sum.workouts} workout{sum.workouts === 1 ? '' : 's'}
        {sum.plannedDays ? ` · ${sum.plannedTrained} of ${sum.plannedDays} planned days trained` : ''}
      </Text>

      <View style={styles.row} importantForAccessibility="no-hide-descendants" aria-hidden>
        {HEAD.map((h, i) => (
          <Text key={i} variant="overline" color="muted" align="center" style={styles.cell}>
            {h}
          </Text>
        ))}
      </View>
      {weeks.map((w, i) => (
        <View key={i} style={styles.row}>
          {w.map((d, j) => (d ? <DayCell key={d.date} day={d} onPress={() => router.push({ pathname: '/history/day', params: { date: d.date } })} /> : <View key={j} style={styles.cell} />))}
        </View>
      ))}

      <View style={styles.legend}>
        <Legend label="Trained">
          <View style={[styles.legendMark, { backgroundColor: c.tick }]} />
        </Legend>
        <Legend label="Missed">
          <View style={[styles.legendMark, styles.dashed, { borderColor: c.muted }]} />
        </Legend>
        <Legend label="Planned">
          <View style={[styles.dot, { backgroundColor: c.accent }]} />
        </Legend>
        <Legend label="Food logged">
          <View style={[styles.bar, { backgroundColor: c.listText }]} />
        </Legend>
      </View>
    </Card>
  );
}

function DayCell({ day, onPress }: { day: CalendarDay; onPress: () => void }) {
  const { c } = useTheme();
  const n = Number(day.date.slice(8));
  const trained = day.kind === 'trained';
  const missed = day.kind === 'missed';
  const showPlanned = day.kind === 'planned';
  const desc = describeDay(day);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${formatFullDate(day.date)}${day.today ? ', today' : ''}${desc ? `: ${desc}` : ''}`}
      style={(s) => [styles.cell, styles.tap, { opacity: s.pressed ? 0.7 : 1 }]}
    >
      {(state) => (
        <>
          <View style={[styles.ring, day.today && { borderColor: c.accent, borderWidth: 2 }, (state as { hovered?: boolean }).hovered && !day.today && { borderColor: c.outline, borderWidth: 1 }]}>
            <View
              style={[
                styles.circle,
                trained && { backgroundColor: c.tick },
                missed && [styles.dashed, { borderColor: c.muted }],
              ]}
            >
              <Text
                numeric
                style={[styles.num, { color: trained ? c.onTick : missed ? c.muted : day.kind === 'rest' && !day.today ? c.listText : c.ink }, day.today && styles.numToday]}
              >
                {n}
              </Text>
            </View>
          </View>
          <View style={styles.marks}>
            {showPlanned ? <View style={[styles.dot, { backgroundColor: c.accent }]} /> : null}
            {day.food ? <View style={[styles.bar, { backgroundColor: c.listText }]} /> : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

function Legend({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.legendItem}>
      {children}
      <Text variant="caption" color="muted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space.xs, marginBottom: space.lg },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, minHeight: 48, justifyContent: 'center' },
  summary: { marginBottom: space.sm },
  row: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center' },
  tap: { minHeight: 54, justifyContent: 'center', paddingVertical: 2 },
  ring: { width: RING, height: RING, borderRadius: RING / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 0, borderColor: 'transparent' },
  circle: { width: RING - 6, height: RING - 6, borderRadius: (RING - 6) / 2, alignItems: 'center', justifyContent: 'center' },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed' },
  num: { fontFamily: fonts.cond700, fontSize: 18, lineHeight: 20 },
  numToday: { fontFamily: fonts.cond800 },
  marks: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  // Food is a short bar, so it reads apart from the planned dot even where the accent is white (Mono).
  bar: { width: 9, height: 3, borderRadius: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.md, rowGap: space.xxs, marginTop: space.sm, paddingHorizontal: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendMark: { width: 12, height: 12, borderRadius: 6 },
});
