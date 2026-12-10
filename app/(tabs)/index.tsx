import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, ElapsedText, Icon, MuscleTile, Screen, Text } from '@/components';
import { useLive } from '@/db';
import { WeekStrip } from '@/features/history/Calendar';
import { StreakBar } from '@/features/home/StreakBar';
import { Avatar } from '@/features/profile/Avatar';
import { WeightCard } from '@/features/weight/WeightCard';
import { templateMuscles } from '@/features/workouts/templateMuscles';
import { useStartWorkout } from '@/features/workouts/useStartWorkout';
import { useTodayPlan } from '@/features/workouts/useTodayPlan';
import { formatFullDate } from '@/lib/format';
import { formatGrams, formatKcal } from '@/lib/nutrition';
import { relativeDayLabel } from '@/lib/schedule';
import { lastDoneLabel } from '@/lib/train';
import { fonts, space, useTheme } from '@/theme';

/** "Tomorrow" → "tomorrow", "Next Monday" → "next Monday"; weekday names keep their capital. */
const inline = (label: string) => label.replace(/^(Tomorrow|Next)\b/, (w) => w.toLowerCase());

/** Home: today at a glance. Your day streak, what to train, this morning's weight, what you've eaten, and this week's training. */
export default function Home() {
  const router = useRouter();
  const { c } = useTheme();
  const { start, sheet } = useStartWorkout();
  const { plan, today, history } = useTodayPlan();
  const active = useLive((r) => r.workouts.active());
  const settings = useLive((r) => r.settings.get());
  const food = useLive((r) => r.diary.day(today), [today]);

  const workoutDates = history.map((h) => h.workout.date);
  const workoutsByDate = new Map<string, number>();
  for (const d of workoutDates) workoutsByDate.set(d, (workoutsByDate.get(d) ?? 0) + 1);
  const upNext = plan.kind === 'free' || plan.kind === 'today' ? plan.upNext : null;
  const alsoToday = plan.kind === 'today' ? plan.alsoToday : 0;

  return (
    <Screen inTabs>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="overline" color="muted">
            {formatFullDate(today)}
          </Text>
          <Text variant="display" accessibilityRole="header">
            Home
          </Text>
        </View>
        <Avatar name={settings.profileName} photoId={settings.profilePhotoId} size={52} label="Profile" onPress={() => router.push('/profile')} />
      </View>
      <StreakBar workoutDates={workoutDates} today={today} />

      {active ? (
        <Pressable onPress={() => router.push('/workout/active')} accessibilityRole="button" accessibilityLabel="Resume workout">
          <Card accent style={styles.resume}>
            <View style={styles.flex}>
              <Text variant="overline" color="accentText">
                Resume workout
              </Text>
              <Text variant="heading" numberOfLines={1}>
                {active.name ?? 'Workout'}
              </Text>
            </View>
            <ElapsedText startedAt={active.startedAt} style={[styles.elapsed, { color: c.ink }]} />
            <Icon name="play" size={22} color={c.accent} />
          </Card>
        </Pressable>
      ) : upNext ? (
        <Card style={styles.training}>
          <View style={styles.trainingTop}>
            <View style={styles.flex}>
              <Text variant="overline" color="accentText">
                {plan.kind === 'today' ? 'Planned today' : 'Up next'}
              </Text>
              <Text style={[styles.name, { color: c.ink }]} numberOfLines={2}>
                {upNext.template.name}
              </Text>
              <Text variant="caption" color="muted">
                {upNext.template.items.length} exercises · {lastDoneLabel(upNext.lastDone, today)}
              </Text>
            </View>
            <MuscleTile px={64} label={upNext.template.name} {...templateMuscles(upNext.template)} />
          </View>
          <Button label="Start workout" icon="play" a11yLabel={`Start ${upNext.template.name}`} onPress={() => start({ kind: 'template', templateId: upNext.template.id })} />
          {alsoToday > 0 ? (
            <Button label={`${alsoToday} more planned today`} kind="ghost" compact onPress={() => router.push('/workouts')} />
          ) : null}
        </Card>
      ) : plan.kind === 'done' || plan.kind === 'rest' ? (
        <Pressable onPress={() => router.push('/workouts')} accessibilityRole="button" accessibilityHint="Opens Train">
          <Card style={styles.training}>
            <Text variant="overline" color="accentText">
              Today
            </Text>
            <Text style={[styles.name, { color: c.ink }]}>{plan.kind === 'done' ? 'Done for today' : 'Rest day'}</Text>
            <Text color="listText">{plan.next ? `Next: ${plan.next.names.join(' + ')}, ${inline(relativeDayLabel(plan.next.date, today))}.` : 'Nothing else planned this week.'}</Text>
          </Card>
        </Pressable>
      ) : (
        <Card style={styles.training}>
          <Text variant="heading">Start training</Text>
          <Text color="muted">Make a template or start an empty workout on Train.</Text>
          <Button label="Go to Train" kind="secondary" onPress={() => router.push('/workouts')} />
        </Card>
      )}

      <View style={styles.tiles}>
        <WeightCard today={today} />
        <Card style={styles.tile}>
          <Pressable
            onPress={() => router.push('/food')}
            accessibilityRole="button"
            accessibilityLabel={food.entryCount ? `Food today: ${formatKcal(food.totals.kcal)} kilocalories. Open Food` : 'Food today: nothing logged yet. Open Food'}
            style={(s) => [styles.tileBody, { opacity: s.pressed ? 0.7 : 1 }]}
          >
            <View style={styles.tileHead}>
              <Icon name="food" size={18} color={c.accent} />
              <Text variant="overline" color="muted" style={styles.flex}>
                Food today
              </Text>
              <Icon name="forward" size={16} color={c.muted} />
            </View>
            {food.entryCount ? (
              <Text style={[styles.tileValue, { color: c.ink }]} numeric numberOfLines={1}>
                {formatKcal(food.totals.kcal)}
                <Text variant="label" color="muted">
                  {' kcal'}
                </Text>
              </Text>
            ) : null}
            <Text variant="caption" color="muted" numeric numberOfLines={2}>
              {food.entryCount
                ? `P ${formatGrams(food.totals.protein)} · C ${formatGrams(food.totals.carbs)} · F ${formatGrams(food.totals.fat)} g`
                : 'Nothing logged yet'}
            </Text>
          </Pressable>
          {food.entryCount === 0 ? <Button label="Add food" kind="accent" icon="plus" compact onPress={() => router.push('/food')} /> : null}
        </Card>
      </View>

      <WeekStrip workoutsByDate={workoutsByDate} today={today} />
      {sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: space.xl, marginBottom: space.md },
  resume: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  elapsed: { fontFamily: fonts.cond700, fontSize: 26, lineHeight: 30 },
  training: { gap: space.sm },
  trainingTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  name: { fontFamily: fonts.cond800i, fontSize: 36, lineHeight: 36, textTransform: 'uppercase', marginTop: 2 },
  tiles: { flexDirection: 'row', alignItems: 'stretch', gap: space.xs, marginVertical: space.sm },
  tile: { flex: 1, gap: space.sm, justifyContent: 'space-between' },
  tileBody: { gap: space.xs },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  tileValue: { fontFamily: fonts.cond800i, fontSize: 34, lineHeight: 38 },
});
