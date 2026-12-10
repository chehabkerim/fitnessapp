import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Icon, Screen, SectionTitle, Text } from '@/components';
import { useLive } from '@/db';
import { NutrientSummary } from '@/features/food/components';
import { WorkoutCard } from '@/features/history/WorkoutCard';
import { useStartWorkout } from '@/features/workouts/useStartWorkout';
import { addDays, toLocalDate } from '@/lib/dates';
import { MEAL_LABELS } from '@/lib/domain';
import { formatDay, formatFullDate } from '@/lib/format';
import { formatAmount, formatKcal } from '@/lib/nutrition';
import { formatBodyWeight } from '@/lib/weight';
import { calendarDay, versionOn } from '@/lib/schedule';
import { fonts, space, useTheme } from '@/theme';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** One calendar day: its workouts, its food, and what was planned. */
export default function Day() {
  const { date: param } = useLocalSearchParams<{ date?: string }>();
  const today = toLocalDate();
  const date = param && ISO.test(param) ? param : today;
  const router = useRouter();
  const { c } = useTheme();
  const { start, sheet } = useStartWorkout();
  const units = useLive((r) => r.settings.get().units);
  const rows = useLive((r) => r.workouts.history().filter((h) => h.workout.date === date), [date]);
  const versions = useLive((r) => r.schedule.versions());
  const food = useLive((r) => r.diary.day(date), [date]);
  const weighIn = useLive((r) => r.weight.on(date), [date]);

  const day = calendarDay(date, { versions, workoutsByDate: new Map([[date, rows.length]]), foodDates: new Set(food.entryCount ? [date] : []), today });
  const future = date > today;
  const go = (d: string) => router.setParams({ date: d });
  const relative = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : date === addDays(today, 1) ? 'Tomorrow' : date.slice(0, 4);
  const openFood = () => router.navigate({ pathname: '/food', params: { date } });

  const status = {
    trained: { label: rows.length === 1 ? 'Trained' : `Trained · ${rows.length} workouts`, body: day.planned.length ? `Planned: ${day.planned.join(', ')}.` : 'Not on the plan.' },
    missed: { label: 'Missed', body: `${day.planned.join(' and ')} ${day.planned.length === 1 ? 'was' : 'were'} planned. No workout logged.` },
    planned: { label: date === today ? 'Planned today' : 'Planned', body: day.planned.join(', ') },
    rest: { label: 'Rest day', body: future ? 'Nothing planned.' : versionOn(versions, date) ? 'Nothing was planned.' : 'No workout logged.' },
  }[day.kind];

  return (
    <Screen
      back
      eyebrow={relative}
      title={formatFullDate(date)}
    >
      <View style={styles.nav}>
        <StepButton dir="back" label={formatDay(addDays(date, -1))} a11y="Previous day" onPress={() => go(addDays(date, -1))} />
        <StepButton dir="forward" label={formatDay(addDays(date, 1))} a11y="Next day" onPress={() => go(addDays(date, 1))} />
      </View>
      <Card style={styles.status} accent={day.kind === 'planned' && date === today}>
        <View style={styles.statusHead}>
          <View
            style={[
              styles.mark,
              day.kind === 'trained' && { backgroundColor: c.tick },
              day.kind === 'missed' && { borderColor: c.muted, borderWidth: 1.5, borderStyle: 'dashed' },
              day.kind === 'planned' && { borderColor: c.accent, borderWidth: 2 },
              day.kind === 'rest' && { borderColor: c.outline, borderWidth: 1.5 },
            ]}
          />
          <Text style={[styles.statusLabel, { color: day.kind === 'missed' ? c.muted : c.ink }]} accessibilityRole="header">
            {status.label}
          </Text>
        </View>
        <Text color="listText">{status.body}</Text>
        {weighIn ? (
          <Pressable onPress={() => router.push('/weight')} accessibilityRole="button" accessibilityLabel={`Weight: ${formatBodyWeight(weighIn.kg, units)}. Open weight`} style={styles.weighIn}>
            <Icon name="scale" size={18} color={c.accent} />
            <Text color="listText" numeric>
              Weight {formatBodyWeight(weighIn.kg, units)}
            </Text>
          </Pressable>
        ) : null}
        {day.kind === 'planned' && date === today ? <Button label="Go to Train" kind="secondary" compact style={styles.left} onPress={() => router.navigate('/workouts')} /> : null}
      </Card>

      {rows.length ? (
        <>
          <SectionTitle>{rows.length === 1 ? 'Workout' : 'Workouts'}</SectionTitle>
          <View style={styles.list}>
            {rows.map((h) => (
              <WorkoutCard
                key={h.workout.id}
                row={h}
                units={units}
                overline={h.workout.importKey == null ? clock(h.workout.startedAt) : 'Imported'}
                onRepeat={() => start({ kind: 'repeat', workoutId: h.workout.id })}
              />
            ))}
          </View>
        </>
      ) : null}

      {!future ? (
        <>
          <SectionTitle right={<Button label="Open in Food" kind="ghost" compact onPress={openFood} />}>Food</SectionTitle>
          {food.entryCount === 0 ? (
            <EmptyState title="No food logged" body="Anything you log in Food for this day shows up here.">
              <Button label="Log food" kind="secondary" onPress={openFood} />
            </EmptyState>
          ) : (
            <Card style={styles.food}>
              <NutrientSummary n={food.totals} label="kcal eaten" />
              {food.meals
                .filter((m) => m.entries.length)
                .map((m) => (
                  <View key={m.meal} style={[styles.meal, { borderTopColor: c.line }]}>
                    <View style={styles.mealHead}>
                      <Text variant="overline" color="muted" style={styles.flex}>
                        {MEAL_LABELS[m.meal]}
                      </Text>
                      <Text style={[styles.kcal, { color: c.ink }]} numeric>
                        {formatKcal(m.totals.kcal)}
                        <Text variant="caption" color="muted">
                          {' '}
                          kcal
                        </Text>
                      </Text>
                    </View>
                    {m.entries.map((e) => (
                      <View key={e.id} style={styles.entry}>
                        <Text variant="label" numberOfLines={1} style={styles.flex}>
                          {e.name}
                          <Text variant="caption" color="muted">
                            {'  '}
                            {formatAmount(e.amount, e.unit)}
                          </Text>
                        </Text>
                        <Text variant="caption" color="listText" numeric>
                          {formatKcal(e.kcal)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
            </Card>
          )}
        </>
      ) : null}
      {sheet}
    </Screen>
  );
}

/** "‹ Thu 26 Nov" / "Sat 28 Nov ›": step through days. */
function StepButton({ dir, label, a11y, onPress }: { dir: 'back' | 'forward'; label: string; a11y: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint={label}
      style={(s) => [styles.step, dir === 'forward' && styles.stepEnd, { opacity: s.pressed ? 0.7 : 1 }]}
    >
      {dir === 'back' ? <Icon name="back" size={18} color={c.accentText} /> : null}
      <Text variant="label" color="accentText">
        {label}
      </Text>
      {dir === 'forward' ? <Icon name="forward" size={18} color={c.accentText} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -space.xs, marginBottom: space.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingRight: space.sm },
  stepEnd: { paddingRight: 0, paddingLeft: space.sm },
  left: { alignSelf: 'flex-start', marginTop: space.xs },
  status: { gap: space.xs },
  weighIn: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, alignSelf: 'flex-start' },
  statusHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mark: { width: 22, height: 22, borderRadius: 11 },
  statusLabel: { fontFamily: fonts.cond800i, fontSize: 30, lineHeight: 32, textTransform: 'uppercase', flexShrink: 1 },
  list: { gap: space.sm },
  food: { gap: space.sm },
  meal: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm, gap: space.xxs },
  mealHead: { flexDirection: 'row', alignItems: 'baseline' },
  kcal: { fontFamily: fonts.cond700, fontSize: 18 },
  entry: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, minHeight: 24 },
});
