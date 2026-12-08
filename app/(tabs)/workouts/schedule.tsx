import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, EmptyState, Icon, IconButton, MuscleTile, Screen, Sheet, Text } from '@/components';
import { useLive, useRepos, type TemplateDetail } from '@/db';
import { templateMuscles } from '@/features/workouts/templateMuscles';
import { toLocalDate } from '@/lib/dates';
import { isEmptyWeek, WEEKDAY_NAMES, WEEKDAYS, weekdayOf, type Weekday, type WeekPlan } from '@/lib/schedule';
import { fonts, layout, radius, space, useTheme } from '@/theme';

/** The weekly schedule builder: templates on the days you train. Every change saves at once, from today on. */
export default function Schedule() {
  const router = useRouter();
  const repos = useRepos();
  const { c } = useTheme();
  const today = toLocalDate();
  const week = useLive((r) => r.schedule.week(today), [today]);
  const templates = useLive((r) => r.templates.list());
  const [picker, setPicker] = useState<Weekday | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const byId = new Map(templates.map((t) => [t.template.id, t]));
  const save = (next: WeekPlan) => repos.schedule.save(next, today);
  const add = (day: Weekday, id: number) => save({ ...week, [day]: [...week[day], id] });
  const remove = (day: Weekday, id: number) => save({ ...week, [day]: week[day].filter((x) => x !== id) });
  const todayWeekday = weekdayOf(today);
  const trainingDays = WEEKDAYS.filter((d) => week[d].length > 0).length;

  if (templates.length === 0) {
    return (
      <Screen back title="Schedule">
        <EmptyState title="No templates yet" body="Make a template first, then put it on the days you train.">
          <Button label="Exercise library" onPress={() => router.push('/exercises')} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen back eyebrow="Your week" title="Schedule">
      <Text color="listText" style={styles.intro}>
        Put your templates on the days you train. Empty days are rest days. Changes apply from today; past days keep the plan they had.
      </Text>
      <Text variant="overline" color="accentText" style={styles.count} accessibilityLiveRegion="polite">
        {trainingDays === 0 ? 'No training days yet' : `${trainingDays} training day${trainingDays === 1 ? '' : 's'} · ${7 - trainingDays} rest`}
      </Text>

      {WEEKDAYS.map((d) => {
        const name = WEEKDAY_NAMES[d];
        const items = week[d].map((id) => byId.get(id)).filter((t): t is TemplateDetail => !!t);
        const isToday = d === todayWeekday;
        return (
          <Card key={d} accent={isToday} style={styles.day}>
            <View style={styles.dayHead}>
              <Text style={[styles.dayName, { color: c.ink }]} accessibilityRole="header">
                {name}
              </Text>
              {isToday ? (
                <Text variant="overline" color="accentText">
                  Today
                </Text>
              ) : null}
              <View style={styles.flex} />
              <Button label="Add" icon="plus" kind="secondary" compact a11yLabel={`Add a template to ${name}`} onPress={() => setPicker(d)} disabled={items.length >= templates.length} />
            </View>
            {items.length === 0 ? (
              <Text color="muted">Rest day</Text>
            ) : (
              items.map((t) => (
                <View key={t.template.id} style={[styles.item, { backgroundColor: c.raised }]}>
                  <MuscleTile px={44} label={t.template.name} {...templateMuscles(t)} />
                  <View style={styles.flex}>
                    <Text style={[styles.itemName, { color: c.ink }]} numberOfLines={1}>
                      {t.template.name}
                    </Text>
                    <Text variant="caption" color="muted">
                      {t.items.length} exercise{t.items.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <IconButton icon="close" label={`Remove ${t.template.name} from ${name}`} onPress={() => remove(d, t.template.id)} />
                </View>
              ))
            )}
          </Card>
        );
      })}

      {!isEmptyWeek(week) ? <Button label="Clear schedule" kind="ghost" style={styles.clear} onPress={() => setConfirmClear(true)} /> : null}

      <Sheet visible={picker != null} onClose={() => setPicker(null)} title={picker ? `Add to ${WEEKDAY_NAMES[picker]}` : ''}>
        {templates.map((t) => {
          const added = picker != null && week[picker].includes(t.template.id);
          return (
            <Pressable
              key={t.template.id}
              accessibilityRole="button"
              accessibilityLabel={added ? `${t.template.name}, already on this day` : `Add ${t.template.name}`}
              aria-disabled={added}
              disabled={added}
              onPress={() => {
                if (picker != null) add(picker, t.template.id);
                setPicker(null);
              }}
              style={(s) => [styles.option, { borderColor: c.line, opacity: added ? 0.5 : s.pressed ? 0.7 : 1, backgroundColor: (s as { hovered?: boolean }).hovered ? c.raised : 'transparent' }]}
            >
              <MuscleTile px={44} label={t.template.name} {...templateMuscles(t)} />
              <View style={styles.flex}>
                <Text variant="bodyMedium">{t.template.name}</Text>
                <Text variant="caption" color="muted">
                  {t.items.length} exercise{t.items.length === 1 ? '' : 's'}
                </Text>
              </View>
              {added ? <Icon name="check" size={20} color={c.accentText} /> : <Icon name="plus" size={20} color={c.muted} />}
            </Pressable>
          );
        })}
      </Sheet>

      <ActionSheet
        visible={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear schedule?"
        message="Every day becomes a rest day from today. Past days keep the plan they had."
        actions={[
          { label: 'Clear schedule', destructive: true, onPress: () => save({ 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }) },
          { label: 'Cancel', onPress: () => {} },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { marginBottom: space.sm },
  count: { marginBottom: space.md },
  day: { gap: space.xs, marginBottom: space.sm },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: layout.minTap },
  dayName: { fontFamily: fonts.cond800i, fontSize: 26, lineHeight: 28, textTransform: 'uppercase' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.row, paddingLeft: space.xs, paddingVertical: space.xxs },
  itemName: { fontFamily: fonts.cond800i, fontSize: 22, lineHeight: 24, textTransform: 'uppercase' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingVertical: space.xs, paddingHorizontal: space.xs, borderBottomWidth: 1, borderRadius: radius.row },
  clear: { alignSelf: 'center', marginTop: space.sm },
});
