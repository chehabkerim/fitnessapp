import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@/components';
import type { HistoryRow } from '@/db';
import { formatVolumeIn } from '@/features/workouts/format';
import { formatDuration } from '@/lib/format';
import type { Units } from '@/lib/domain';
import { unitLabel } from '@/lib/units';
import { fonts, space, useTheme } from '@/theme';

/** A finished workout in History and on a day: name, volume, duration, PRs and exercises; opens the workout. */
export function WorkoutCard({ row, units, overline, onRepeat }: { row: HistoryRow; units: Units; overline: string; onRepeat?: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const h = row;
  const name = h.workout.name ?? 'Workout';
  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => router.push({ pathname: '/history/workout', params: { id: String(h.workout.id) } })}
        accessibilityRole="button"
        accessibilityLabel={`${overline}, ${name}`}
        style={styles.main}
      >
        <Text variant="overline" color="muted">
          {overline}
        </Text>
        <Text style={[styles.name, { color: c.ink }]} numberOfLines={1}>
          {name}
        </Text>
        <View style={styles.metaRow}>
          <Text style={[styles.metric, { color: c.ink }]} numeric>
            {formatVolumeIn(h.volume, units)}
            <Text variant="caption" color="muted">
              {' '}
              {unitLabel(units)}
            </Text>
          </Text>
          {/* Imported sessions have no times, so no duration. */}
          {h.workout.importKey == null && (
            <Text style={[styles.metric, { color: c.ink }]} numeric>
              {formatDuration(h.durationMs)}
            </Text>
          )}
          {h.prs > 0 && (
            <Text style={[styles.pr, { color: c.accentText }]} numeric>
              {h.prs} PR{h.prs === 1 ? '' : 's'}
            </Text>
          )}
        </View>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {h.exerciseNames.join(' · ')}
        </Text>
      </Pressable>
      {onRepeat ? <Button label="Repeat" kind="secondary" compact icon="repeat" a11yLabel={`Repeat ${name}`} onPress={onRepeat} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  main: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.cond800i, fontSize: 28, lineHeight: 30, textTransform: 'uppercase' },
  metaRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  metric: { fontFamily: fonts.cond700, fontSize: 20 },
  pr: { fontFamily: fonts.cond800i, fontSize: 18 },
});
