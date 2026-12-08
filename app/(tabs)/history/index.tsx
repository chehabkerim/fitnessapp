import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { useLive } from '@/db';
import { Calendar } from '@/features/history/Calendar';
import { WorkoutCard } from '@/features/history/WorkoutCard';
import { useStartWorkout } from '@/features/workouts/useStartWorkout';
import { useNow } from '@/hooks/useNow';
import { groupByWeek, toLocalDate } from '@/lib/dates';
import { formatDayMonth, formatWeekLabel } from '@/lib/format';
import { space } from '@/theme';

export default function History() {
  const router = useRouter();
  const { start, sheet } = useStartWorkout();
  const units = useLive((r) => r.settings.get().units);
  // Each row carries its PR count (exercises that beat their best, replayed over all history).
  const rows = useLive((r) => r.workouts.history());
  const today = toLocalDate(new Date(useNow(60_000)));
  const weeks = groupByWeek(rows, (h) => h.workout.date);
  const workoutsByDate = new Map<string, number>();
  for (const h of rows) workoutsByDate.set(h.workout.date, (workoutsByDate.get(h.workout.date) ?? 0) + 1);

  return (
    <Screen title="History" inTabs right={<Button label="Badges" kind="ghost" compact onPress={() => router.push('/badges')} />}>
      <Calendar workoutsByDate={workoutsByDate} today={today} />
      {rows.length === 0 ? (
        <EmptyState title="No workouts yet" body="Finished workouts appear here, week by week, with their volume and records.">
          <Button label="Go to Train" onPress={() => router.push('/workouts')} />
        </EmptyState>
      ) : (
        weeks.map((wk) => (
          <View key={wk.weekStart} style={styles.week}>
            <Text variant="overline" color="accentText" style={styles.weekLabel}>
              {formatWeekLabel(wk.weekStart, today)}
            </Text>
            {wk.items.map((h) => (
              <WorkoutCard key={h.workout.id} row={h} units={units} overline={formatDayMonth(h.workout.date)} onRepeat={() => start({ kind: 'repeat', workoutId: h.workout.id })} />
            ))}
          </View>
        ))
      )}
      {sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  week: { marginBottom: space.lg, gap: space.sm },
  weekLabel: { marginBottom: -space.xxs },
});
