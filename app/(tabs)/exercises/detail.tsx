import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, Divider, EmptyState, EquipmentGlyph, ExerciseHero, IconButton, LineChart, Screen, SectionTitle, Text } from '@/components';
import { useLive, useRepos } from '@/db';
import { Cues, MuscleLegend } from '@/features/workouts/ExerciseInfoSheet';
import { formatRecord, formatSetLong } from '@/features/workouts/format';
import { EQUIPMENT_LABELS, LOG_TYPE_LABELS } from '@/lib/domain';
import { estimateOneRepMax } from '@/lib/e1rm';
import { formatDay } from '@/lib/format';
import { bestSet, prLabel, seriesHistory, type PrKind } from '@/lib/prs';
import { displayWeight, unitLabel } from '@/lib/units';
import { photos } from '@/platform/photos';
import { fonts, radius, space, useTheme } from '@/theme';

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const repos = useRepos();
  const { c } = useTheme();
  const exercise = useLive((r) => r.exercises.get(Number(id)), [id]);
  const sessions = useLive((r) => r.workouts.sessions(Number(id)), [id]);
  const units = useLive((r) => r.settings.get().units);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  if (!exercise) {
    return (
      <Screen back>
        <EmptyState title="Exercise not found" />
      </Screen>
    );
  }

  // PRs are measured against the current series (a 40%+ jump in working weight starts a new one).
  const best = bestSet(seriesHistory([...sessions].reverse().map((s) => s.sets), exercise), exercise);
  const bestKind: PrKind = exercise.logType === 'duration' ? 'duration' : exercise.logType === 'reps' ? 'reps' : 'weight';
  const bestText = !best
    ? '—'
    : bestKind === 'duration'
      ? formatRecord({ kind: 'duration', value: best.durationSec!, weightKg: null }, exercise, units)
      : bestKind === 'reps'
        ? formatRecord({ kind: 'reps', value: best.reps!, weightKg: null }, exercise, units)
        : formatRecord({ kind: 'reps', value: best.reps!, weightKg: best.weightKg }, exercise, units);
  const records = [
    { key: 'best', label: prLabel({ kind: bestKind }, exercise), value: bestText },
    { key: 'sessions', label: 'Sessions', value: String(sessions.length) },
  ];
  const each = exercise.loadMode === 'per_dumbbell';
  const chartPoints =
    exercise.logType === 'weight_reps'
      ? [...sessions]
          .reverse()
          .map((s) => ({ s, best: Math.max(0, ...s.sets.filter((x) => !x.isWarmup).map((x) => estimateOneRepMax(x.weightKg, x.reps) ?? 0)) }))
          .filter((p) => p.best > 0)
          .map((p) => ({ x: p.s.startedAt, y: p.best, label: formatDay(p.s.date).slice(4) }))
      : [];

  // From the photo library or the camera. The buttons don't lock while the picker is open (closing it without a
  // choice must not leave them disabled); a photo that can't be used says why.
  const takePhoto = async (source: 'library' | 'camera') => {
    setPhotoError(null);
    try {
      const pid = await photos.capture(source);
      if (!pid) return;
      setBusy(true);
      if (exercise.photoId) await photos.remove(exercise.photoId);
      repos.exercises.setPhoto(exercise.id, pid);
    } catch (e) {
      setPhotoError(e instanceof Error && e.message ? e.message : 'That photo couldn’t be used. Try another one.');
    } finally {
      setBusy(false);
    }
  };

  const menuActions = [
    ...(photos.canCapture
      ? [
          { label: exercise.photoId ? 'Replace with a photo from library' : 'Add a photo from library', onPress: () => void takePhoto('library') },
          { label: exercise.photoId ? 'Replace with a new photo' : 'Take a photo', onPress: () => void takePhoto('camera') },
        ]
      : []),
    ...(exercise.photoId ? [{ label: 'Remove photo', onPress: () => { void photos.remove(exercise.photoId!); repos.exercises.setPhoto(exercise.id, null); } }] : []),
    { label: 'Edit exercise', onPress: () => router.push({ pathname: '/exercise/edit', params: { id: String(exercise.id) } }) },
    { label: 'Archive exercise', destructive: true, onPress: () => { repos.exercises.setArchived(exercise.id, true); router.back(); } },
  ];

  return (
    <Screen back title={exercise.name} right={<IconButton icon="more" label="Exercise options" onPress={() => setMenu(true)} disabled={busy} />}>
      <ExerciseHero exercise={exercise} />

      <View style={styles.facts}>
        <View style={styles.row}>
          <EquipmentGlyph equipment={exercise.equipment} size={20} />
          <Text variant="label" style={styles.flex}>
            {EQUIPMENT_LABELS[exercise.equipment]}
            <Text variant="label" color="muted">
              {'  ·  '}
              {LOG_TYPE_LABELS[exercise.logType]}
              {each ? '  ·  weight per dumbbell' : ''}
            </Text>
          </Text>
        </View>
        <MuscleLegend exercise={exercise} />
      </View>

      {photos.canCapture && !exercise.photoId && (
        <View style={styles.photoBtns}>
          <Button label="Photo from library" icon="profile" kind="secondary" compact onPress={() => void takePhoto('library')} loading={busy} />
          <Button label="Take a photo" icon="camera" kind="secondary" compact onPress={() => void takePhoto('camera')} />
        </View>
      )}
      {photoError ? (
        <Text color="danger" accessibilityLiveRegion="polite" style={styles.photoBtn}>
          {photoError}
        </Text>
      ) : null}

      {exercise.cues.length > 0 && (
        <>
          <SectionTitle>How to</SectionTitle>
          <Cues cues={exercise.cues} />
        </>
      )}

      <SectionTitle>Personal records</SectionTitle>
      {sessions.length === 0 ? (
        <Text color="muted">Records appear after your first session with this exercise.</Text>
      ) : (
        <View style={styles.prGrid}>
          {records.map((rec) => (
            <View key={rec.key} style={[styles.prCard, { borderColor: c.line, backgroundColor: c.surface }]} accessible accessibilityLabel={`${rec.label}: ${rec.value === '—' ? 'none yet' : rec.value}`}>
              <Text variant="caption" color="muted">{rec.label}</Text>
              <RecordValue text={rec.value} />
            </View>
          ))}
        </View>
      )}

      {chartPoints.length >= 2 && (
        <>
          <SectionTitle>Estimated 1RM</SectionTitle>
          <Card>
            <LineChart
              points={chartPoints}
              format={(v) => `${displayWeight(v, units)} ${unitLabel(units)}${each ? ' each' : ''}`}
              accessibilityLabel={`Estimated one-rep max over ${chartPoints.length} sessions, latest ${displayWeight(chartPoints[chartPoints.length - 1]!.y, units)} ${unitLabel(units)}`}
            />
          </Card>
        </>
      )}

      <SectionTitle>History</SectionTitle>
      {sessions.length === 0 ? (
        <Text color="muted">No sessions yet.</Text>
      ) : (
        <Card padded={false}>
          {sessions.map((s, i) => (
            <View key={s.workoutId}>
              {i > 0 && <Divider inset={space.md} />}
              <View style={styles.session}>
                <Text variant="label" color="muted" onPress={() => router.push({ pathname: '/history/workout', params: { id: String(s.workoutId) } })}>
                  {formatDay(s.date)}
                </Text>
                {s.sets.map((x, n) => (
                  <Text key={x.id} numeric color={x.isWarmup ? 'muted' : 'ink'}>
                    {x.isWarmup ? 'W  ' : `${n + 1}  `}
                    {formatSetLong(x, exercise, units)}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </Card>
      )}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={exercise.name} actions={menuActions} />
    </Screen>
  );
}

/** "31.75 kg each" → large "31.75" with "kg each" beneath, so values never wrap mid-unit. */
function RecordValue({ text }: { text: string }) {
  const { c } = useTheme();
  const [num, ...rest] = text.split(' ');
  return (
    <View>
      <Text style={[styles.prValue, { color: c.ink }]} numeric>
        {num}
      </Text>
      {rest.length > 0 && (
        <Text variant="caption" color="muted">
          {rest.join(' ')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  facts: { gap: space.sm, marginTop: space.lg },
  photoBtn: { marginTop: space.md, alignSelf: 'flex-start' },
  photoBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  prGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  prCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: radius.card, padding: space.md, gap: space.xxs },
  prValue: { fontFamily: fonts.cond800i, fontSize: 28, lineHeight: 34 },
  session: { padding: space.md, gap: 2 },
});
