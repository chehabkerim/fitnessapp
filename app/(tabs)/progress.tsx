import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, SectionTitle, Text } from '@/components';
import { useLive } from '@/db';
import { GainBars, LiftChart, MonthBars } from '@/features/progress/charts';
import { WeightCard } from '@/features/weight/WeightCard';
import { toLocalDate } from '@/lib/dates';
import { formatLongDate } from '@/lib/format';
import { MUSCLE_GROUPS, type MuscleGroup, type Units } from '@/lib/domain';
import { BIG_GAIN, formatGain, formatProgressWeight, headerSentence, type LiftStats } from '@/lib/progress';
import { unitLabel } from '@/lib/units';
import { fonts, radius, space, useTheme } from '@/theme';

export default function Progress() {
  const router = useRouter();
  const today = toLocalDate();
  const units = useLive((r) => r.settings.get().units);
  // Re-runs after every write while this screen is focused, so a finished workout shows up straight away.
  const p = useLive((r) => r.progress.summary(today), [today]);

  if (!p.hasWorkouts) {
    return (
      <Screen title="Progress" inTabs>
        <WeightCard today={today} wide />
        <EmptyState title="No progress yet" body="Log your first workout to see progress here.">
          <Button label="Go to Train" onPress={() => router.push('/workouts')} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen title="Progress" inTabs>
      <Text style={styles.header}>{headerSentence(p)}</Text>
      <WeightCard today={today} wide />

      <Text variant="overline" color="muted" style={styles.tilesLabel}>
        All time
      </Text>
      <View style={styles.tiles}>
        <Tile label="Sessions" value={p.sessions.toLocaleString('en-GB')} />
        <Tile label="PRs" value={p.prs.toLocaleString('en-GB')} />
        <Tile label="Completion" value={p.completion == null ? '–' : `${Math.round(p.completion * 100)}%`} a11y={p.completion == null ? 'Completion: no planned exercises yet' : undefined} />
        <Tile label={`Lifts up ${Math.round(BIG_GAIN * 100)}%+`} value={String(p.bigGainers)} of={p.lifts.length} />
      </View>

      <SectionTitle>Lift progression</SectionTitle>
      {p.lifts.length ? <LiftSection lifts={p.lifts} initial={p.gains[0]!} units={units} /> : <Text color="muted">Lifts show here once you’ve trained them in 4 sessions.</Text>}

      {p.gains.length ? (
        <>
          <SectionTitle>Strength gain by lift</SectionTitle>
          <Text variant="caption" color="muted" style={styles.hint}>
            Best working weight against where you started.
          </Text>
          <Card>
            <GainBars lifts={p.gains} />
          </Card>
        </>
      ) : null}

      <SectionTitle>Sessions per month</SectionTitle>
      <Card>
        <MonthBars months={p.months} value={(m) => m.sessions} noun={['session', 'sessions']} />
      </Card>

      <SectionTitle>PRs per month</SectionTitle>
      <Card>
        <MonthBars months={p.months} value={(m) => m.prs} noun={['PR', 'PRs']} />
      </Card>

      {p.lifts.length ? (
        <>
          <SectionTitle>Every lift</SectionTitle>
          <Text variant="caption" color="muted" style={styles.hint}>
            Working weights in {unitLabel(units)}. Last is highlighted when it’s below your best.
          </Text>
          <LiftTable lifts={p.lifts} units={units} />
        </>
      ) : null}
    </Screen>
  );
}

function Tile({ label, value, of, a11y }: { label: string; value: string; of?: number; a11y?: string }) {
  const { c } = useTheme();
  return (
    <Card style={styles.tile} accessible accessibilityLabel={a11y ?? `${label}: ${value}${of != null ? ` of ${of}` : ''}`}>
      <Text style={[styles.tileValue, { color: c.ink }]} numeric>
        {value}
        {of != null ? (
          <Text variant="label" color="muted" numeric>
            {` of ${of}`}
          </Text>
        ) : null}
      </Text>
      <Text variant="overline" color="muted">
        {label}
      </Text>
    </Card>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      hitSlop={{ top: 2, bottom: 2 }}
      style={(s) => [
        styles.chip,
        { backgroundColor: c.raised, borderColor: selected ? c.accent : 'transparent', opacity: s.pressed ? 0.85 : 1 },
      ]}
    >
      <Text variant="label" color={selected ? 'accentText' : 'listText'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Muscle-group tabs: text with an accent underline when selected (the lifts below are pills). */
function GroupTab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={(s) => [styles.groupTab, { borderBottomColor: selected ? c.accent : 'transparent', opacity: s.pressed ? 0.85 : 1 }]}
    >
      <Text variant="overline" color={selected ? 'accentText' : 'muted'}>
        {label}
      </Text>
    </Pressable>
  );
}

function LiftSection({ lifts, initial, units }: { lifts: LiftStats[]; initial: LiftStats; units: Units }) {
  const [liftId, setLiftId] = useState(initial.exercise.id);
  const lift = lifts.find((l) => l.exercise.id === liftId) ?? initial;
  const groups = MUSCLE_GROUPS.filter((g) => lifts.some((l) => l.group === g));
  const [group, setGroup] = useState<MuscleGroup>(lift.group);
  const inGroup = lifts.filter((l) => l.group === group);
  const each = lift.exercise.loadMode === 'per_dumbbell';
  const w = (kg: number) => `${formatProgressWeight(kg, units)}`;

  return (
    <View>
      <View style={styles.groupRow} accessibilityRole="radiogroup" accessibilityLabel="Muscle group">
        {groups.map((g) => (
          <GroupTab
            key={g}
            label={g}
            selected={g === group}
            onPress={() => {
              setGroup(g);
              // Keep the lift when it's in the group; otherwise show the group's biggest gain.
              if (lift.group !== g) setLiftId([...lifts.filter((l) => l.group === g)].sort((a, b) => b.gain - a.gain)[0]!.exercise.id);
            }}
          />
        ))}
      </View>
      <View style={[styles.chipRow, styles.chipWrap]} accessibilityRole="radiogroup" accessibilityLabel="Lift">
        {inGroup.map((l) => (
          <Chip key={l.exercise.id} label={l.exercise.name} selected={l.exercise.id === lift.exercise.id} onPress={() => setLiftId(l.exercise.id)} />
        ))}
      </View>

      <Card style={styles.chartCard}>
        <Text variant="subheading" numberOfLines={2}>
          {lift.exercise.name}
        </Text>
        <Text variant="caption" color="muted" style={styles.hint}>
          Working weight ({unitLabel(units)}
          {each ? ' each' : ''}): your first set each session. Tap the chart to read a session.
        </Text>
        <LiftChart key={lift.exercise.id} lift={lift} units={units} />
        {lift.seriesCount > 1 ? (
          <Text variant="caption" color="muted" style={styles.seriesNote}>
            The line breaks where the weight jumped more than 40% in one session (a new setup). Start and gain count from {formatLongDate(lift.start.date)}.
          </Text>
        ) : null}
        <View style={styles.statRow}>
          <Stat label="Start" value={w(lift.start.weightKg)} />
          <Stat label="Best" value={w(lift.best.weightKg)} />
          <Stat label="Last logged" value={w(lift.last.weightKg)} accent={lift.lastBelowBest} />
          <Stat label="Gain" value={formatGain(lift.gain)} />
        </View>
      </Card>
    </View>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${accent ? ', below your best' : ''}`}>
      <Text style={[styles.statValue, { color: accent ? c.accentText : c.ink }]} numeric numberOfLines={1}>
        {value}
      </Text>
      <Text variant="overline" color="muted" numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

function LiftTable({ lifts, units }: { lifts: LiftStats[]; units: Units }) {
  const { c } = useTheme();
  const w = (kg: number) => formatProgressWeight(kg, units);
  const u = unitLabel(units);
  return (
    <Card padded={false} style={styles.table}>
      <View style={[styles.tr, styles.th, { borderBottomColor: c.line }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="overline" color="muted" style={styles.tdName}>
          Lift
        </Text>
        {['Start', 'Best', 'Last', 'Gain'].map((h) => (
          <Text key={h} variant="overline" color="muted" style={styles.td}>
            {h}
          </Text>
        ))}
      </View>
      {lifts.map((l, i) => {
        const each = l.exercise.loadMode === 'per_dumbbell' ? ' each' : '';
        return (
          <View
            key={l.exercise.id}
            style={[styles.tr, i < lifts.length - 1 && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }]}
            accessible
            accessibilityLabel={`${l.exercise.name}: start ${w(l.start.weightKg)} ${u}${each}, best ${w(l.best.weightKg)}, last ${w(l.last.weightKg)}${l.lastBelowBest ? ' (below best)' : ''}, up ${formatGain(l.gain)}`}
          >
            <View style={styles.tdName}>
              <Text variant="label" numberOfLines={2}>
                {l.exercise.name}
              </Text>
              {each ? (
                <Text variant="caption" color="muted">
                  {u} each
                </Text>
              ) : null}
            </View>
            <Text style={[styles.td, styles.num, { color: c.listText }]} numeric>
              {w(l.start.weightKg)}
            </Text>
            <Text style={[styles.td, styles.num, { color: c.ink }]} numeric>
              {w(l.best.weightKg)}
            </Text>
            <Text style={[styles.td, styles.num, { color: l.lastBelowBest ? c.accentText : c.ink }]} numeric>
              {w(l.last.weightKg)}
            </Text>
            <Text style={[styles.td, styles.num, { color: c.ink }]} numeric>
              {formatGain(l.gain)}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 27, marginBottom: space.lg },
  tilesLabel: { marginBottom: space.xs },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { flexBasis: '47%', flexGrow: 1, gap: 2, borderRadius: radius.card },
  tileValue: { fontFamily: fonts.cond800i, fontSize: 40, lineHeight: 42 },
  hint: { marginBottom: space.sm },
  groupRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, marginBottom: space.sm },
  groupTab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2 },
  chipRow: { flexDirection: 'row', gap: space.xs, paddingBottom: space.sm },
  chipWrap: { flexWrap: 'wrap' },
  chip: { minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1.5, justifyContent: 'center', maxWidth: 320 },
  chartCard: { marginTop: space.xs, gap: 2 },
  seriesNote: { marginTop: space.xs },
  statRow: { flexDirection: 'row', marginTop: space.md, gap: space.xs },
  stat: { flex: 1, minWidth: 0, gap: 2 },
  statValue: { fontFamily: fonts.cond800i, fontSize: 28, lineHeight: 30 },
  table: { overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 48, gap: space.xs },
  th: { minHeight: 36, paddingVertical: space.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  tdName: { flex: 1, minWidth: 0 },
  td: { width: 50, textAlign: 'right' },
  num: { fontFamily: fonts.cond700, fontSize: 17, lineHeight: 20 },
});
