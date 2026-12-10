import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, IconButton, Text } from '@/components';
import { useLive } from '@/db';
import { formatFullDate, formatMonth } from '@/lib/format';
import { addDays, weekStart } from '@/lib/dates';
import { addMonths, attendance, calendarDay, calendarMonth, type CalendarDay } from '@/lib/schedule';
import { fonts, radius, space, useTheme } from '@/theme';

const HEAD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** What a day was, in words: the cell's accessible name. */
export function describeDay(d: CalendarDay): string {
  const parts: string[] = [];
  if (d.kind === 'trained') parts.push(d.workouts === 1 ? 'trained' : `trained, ${d.workouts} workouts`);
  else if (d.kind === 'missed') parts.push('missed');
  if (d.planned.length) parts.push(`planned: ${d.planned.join(', ')}`);
  if (d.food) parts.push('food logged');
  return parts.join('; ');
}

/**
 * Top of History: days trained this week (against the schedule), this month and in total, then the month
 * calendar. A tick under days you trained, a dot under planned days, a ring under planned days you missed;
 * today is boxed. Tap a day to open it.
 */
export function Calendar({ workoutsByDate, today }: { workoutsByDate: Map<string, number>; today: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const versions = useLive((r) => r.schedule.versions());
  const foodDates = useLive((r) => r.diary.datesWithEntries(`${month}-01`, `${month}-31`), [month]);
  const input = { versions, workoutsByDate, foodDates: new Set(foodDates), today };
  const days = calendarMonth(month, input);
  const counts = attendance(input);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));

  return (
    <View style={styles.wrap}>
      <View style={styles.tiles}>
        <Tile
          label="This week"
          value={String(counts.week.trained)}
          detail={counts.week.planned ? `of ${counts.week.planned} planned` : 'days trained'}
          a11y={counts.week.planned ? `This week: ${counts.week.trained} of ${counts.week.planned} planned days trained` : `This week: ${counts.week.trained} days trained`}
        />
        <Tile label="This month" value={String(counts.month)} detail="days trained" a11y={`This month: ${counts.month} days trained`} />
        <Tile label="Total" value={counts.total.toLocaleString('en-GB')} detail="days trained" a11y={`Total: ${counts.total} days trained`} />
      </View>

      <Card style={styles.card}>
        <View style={styles.head}>
          <IconButton icon="back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <Pressable onPress={() => setMonth(thisMonth)} accessibilityRole="button" accessibilityLabel={`${formatMonth(month, true)}. Go to this month`} style={styles.title}>
            <Text variant="heading" accessibilityRole="header" numeric>
              {formatMonth(month, true)}
            </Text>
          </Pressable>
          <IconButton icon="forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} disabled={month >= addMonths(thisMonth, 3)} />
          <View style={styles.flex} />
          <Pressable
            onPress={() => router.push('/schedule')}
            accessibilityRole="button"
            accessibilityLabel="Edit weekly schedule"
            style={(s) => [styles.edit, { opacity: s.pressed ? 0.7 : 1 }]}
          >
            <Text variant="label" color="accentText">
              Schedule
            </Text>
            <Icon name="edit" size={16} color={c.accentText} />
          </Pressable>
        </View>

        <View style={styles.row} importantForAccessibility="no-hide-descendants" aria-hidden>
          {HEAD.map((h) => (
            <Text key={h} variant="label" color="muted" align="center" style={styles.cell}>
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
            <Icon name="check" size={16} color={c.second} strokeWidth={2.5} />
          </Legend>
          <Legend label="Missed">
            <View style={[styles.ring, { borderColor: c.muted }]} />
          </Legend>
          <Legend label="Planned">
            <View style={[styles.dot, { backgroundColor: c.accent }]} />
          </Legend>
        </View>
      </Card>
    </View>
  );
}

function Tile({ label, value, detail, a11y }: { label: string; value: string; detail: string; a11y: string }) {
  const { c } = useTheme();
  return (
    <Card style={styles.tile} accessible accessibilityLabel={a11y}>
      <Text variant="overline" color="muted" numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.tileValue, { color: c.ink }]} numeric numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" color="muted" numberOfLines={1}>
        {detail}
      </Text>
    </Card>
  );
}

/** This week, Monday to Sunday, with the calendar's marks (Home). Tap a day to open it; the title opens History. */
export function WeekStrip({ workoutsByDate, today }: { workoutsByDate: Map<string, number>; today: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const versions = useLive((r) => r.schedule.versions());
  const input = { versions, workoutsByDate, foodDates: new Set<string>(), today };
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => calendarDay(addDays(start, i), input));
  const counts = attendance(input);
  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => router.push('/history')}
        accessibilityRole="button"
        accessibilityLabel={`This week: ${counts.week.trained} ${counts.week.trained === 1 ? 'day' : 'days'} trained${counts.week.planned ? ` of ${counts.week.planned} planned` : ''}. Open calendar`}
        style={(s) => [styles.weekHead, { opacity: s.pressed ? 0.7 : 1 }]}
      >
        <Icon name="calendar" size={18} color={c.accent} />
        <Text variant="overline" color="muted" style={styles.flex}>
          This week
        </Text>
        <Text variant="label" color="listText" numeric>
          {counts.week.trained}
          {counts.week.planned ? ` of ${counts.week.planned}` : ''} {counts.week.planned ? 'planned' : counts.week.trained === 1 ? 'day trained' : 'days trained'}
        </Text>
        <Icon name="forward" size={16} color={c.muted} />
      </Pressable>
      <View style={styles.row}>
        {HEAD.map((h) => (
          <Text key={h} variant="label" color="muted" align="center" style={styles.cell} accessible={false}>
            {h}
          </Text>
        ))}
      </View>
      <View style={styles.row}>
        {days.map((d) => (
          <DayCell key={d.date} day={d} onPress={() => router.push(`/history/day?date=${d.date}`)} />
        ))}
      </View>
    </Card>
  );
}

function DayCell({ day, onPress }: { day: CalendarDay; onPress: () => void }) {
  const { c } = useTheme();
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
          <View
            style={[
              styles.numBox,
              day.today && { borderColor: c.accent },
              !day.today && (state as { hovered?: boolean }).hovered && { borderColor: c.outline },
            ]}
          >
            <Text numeric style={[styles.num, { color: c.ink }]}>
              {Number(day.date.slice(8))}
            </Text>
          </View>
          <View style={styles.marks}>
            {day.kind === 'trained' ? <Icon name="check" size={16} color={c.second} strokeWidth={2.5} /> : null}
            {day.kind === 'missed' ? <View style={[styles.ring, { borderColor: c.muted }]} /> : null}
            {day.kind === 'planned' ? <View style={[styles.dot, { backgroundColor: c.accent }]} /> : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

function Legend({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.legendItem}>
      <View style={styles.legendMark}>{children}</View>
      <Text variant="caption" color="muted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: space.sm, marginBottom: space.lg },
  tiles: { flexDirection: 'row', gap: space.xs },
  tile: { flex: 1, gap: 2, paddingHorizontal: space.sm, borderRadius: radius.card },
  tileValue: { fontFamily: fonts.cond800i, fontSize: 36, lineHeight: 38 },
  card: { paddingHorizontal: space.xs, paddingTop: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: space.xs },
  title: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 2 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingHorizontal: space.xs },
  row: { flexDirection: 'row' },
  weekHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: space.xs },
  cell: { flex: 1, alignItems: 'center' },
  tap: { minHeight: 60, justifyContent: 'center', paddingVertical: 2 },
  numBox: { minWidth: 40, height: 36, borderRadius: radius.sm, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: fonts.cond800, fontSize: 22, lineHeight: 26 },
  marks: { height: 16, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  ring: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.lg, rowGap: space.xxs, marginTop: space.xs, marginBottom: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendMark: { width: 16, alignItems: 'center' },
});
