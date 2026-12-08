import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, IconButton, Screen, Text } from '@/components';
import { useLive, useRepos, type FoodEntryRow } from '@/db';
import { NutrientSummary } from '@/features/food/components';
import { addDays, toLocalDate } from '@/lib/dates';
import { MEAL_LABELS, MEALS, type Meal } from '@/lib/domain';
import { formatDay } from '@/lib/format';
import { formatAmount, formatKcal } from '@/lib/nutrition';
import { fonts, space, useTheme } from '@/theme';

const dayLabel = (date: string, today: string) => (date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : formatDay(date));

export default function Food() {
  const router = useRouter();
  const repos = useRepos();
  const today = toLocalDate();
  // A date can be passed in (the day screen's "Open in Food"); the day switcher takes it from there.
  const { date: param } = useLocalSearchParams<{ date?: string }>();
  const valid = (d?: string): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today;
  const [date, setDate] = useState(valid(param) ? param : today);
  const [seenParam, setSeenParam] = useState(param);
  if (param !== seenParam) {
    setSeenParam(param);
    if (valid(param)) setDate(param);
  }
  const day = useLive((r) => r.diary.day(date), [date]);
  const copyable = useLive((r) => MEALS.filter((m) => r.diary.hasMeal(addDays(date, -1), m)), [date]);

  const add = (meal: Meal) => router.push({ pathname: '/food/add', params: { meal, date } });

  return (
    <Screen title="Food" inTabs>
      <View style={styles.dateRow}>
        <IconButton icon="back" label="Previous day" onPress={() => setDate(addDays(date, -1))} />
        <Pressable onPress={() => setDate(today)} accessibilityRole="button" accessibilityLabel={`${dayLabel(date, today)}. Go to today`} style={styles.dateLabel}>
          <Text variant="heading" align="center">
            {dayLabel(date, today)}
          </Text>
        </Pressable>
        <IconButton icon="forward" label="Next day" onPress={() => setDate(addDays(date, 1))} disabled={date >= today} />
      </View>

      <Card style={styles.totals}>
        <NutrientSummary n={day.totals} label="kcal eaten" />
        {day.entryCount === 0 ? (
          <Text color="muted">{date === today ? 'Nothing logged yet today.' : 'Nothing logged this day.'}</Text>
        ) : null}
      </Card>

      {day.meals.map((m) => (
        <Card key={m.meal} style={styles.meal}>
          <View style={styles.mealHead}>
            <Text variant="heading" style={styles.flex}>
              {MEAL_LABELS[m.meal]}
            </Text>
            {m.entries.length ? (
              <Text style={[styles.mealKcal]} numeric accessibilityLabel={`${formatKcal(m.totals.kcal)} kilocalories`}>
                {formatKcal(m.totals.kcal)}
                <Text variant="caption" color="muted">
                  {' '}
                  kcal
                </Text>
              </Text>
            ) : null}
          </View>
          {m.entries.map((e) => (
            <EntryRow key={e.id} entry={e} onPress={() => router.push({ pathname: '/food/item', params: { entry: String(e.id) } })} />
          ))}
          <View style={styles.mealActions}>
            <Button label="Add food" icon="plus" kind="secondary" compact a11yLabel={`Add food to ${MEAL_LABELS[m.meal]}`} onPress={() => add(m.meal)} />
            {!m.entries.length && copyable.includes(m.meal) ? (
              <Button
                label="Copy yesterday"
                kind="ghost"
                compact
                a11yLabel={`Copy yesterday's ${MEAL_LABELS[m.meal].toLowerCase()}`}
                onPress={() => repos.diary.copyMeal(date, m.meal)}
              />
            ) : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function EntryRow({ entry, onPress }: { entry: FoodEntryRow; onPress: () => void }) {
  const { c } = useTheme();
  const detail = [formatAmount(entry.amount, entry.unit), entry.brand].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${entry.name}, ${detail}, ${formatKcal(entry.kcal)} kilocalories. Edit`}
      style={(s) => [styles.entry, { borderBottomColor: c.line, backgroundColor: s.pressed ? c.raised : 'transparent' }]}
    >
      <View style={styles.flex}>
        <Text variant="label" numberOfLines={1}>
          {entry.name}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Text style={[styles.entryKcal, { color: c.ink }]} numeric>
        {formatKcal(entry.kcal)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.sm },
  dateLabel: { flex: 1, minHeight: 48, justifyContent: 'center' },
  totals: { gap: space.sm, marginBottom: space.md },
  meal: { gap: space.xs, marginBottom: space.sm },
  mealHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  mealKcal: { fontFamily: fonts.cond700, fontSize: 20 },
  mealActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingVertical: space.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  entryKcal: { fontFamily: fonts.cond700, fontSize: 18 },
});
