import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Divider, EmptyState, Icon, Screen, SectionTitle, SegmentedControl, Text } from '@/components';
import { useLive } from '@/db';
import { WeightChart } from '@/features/weight/charts';
import { WeightSheet } from '@/features/weight/WeightSheet';
import { useNow } from '@/hooks/useNow';
import { toLocalDate } from '@/lib/dates';
import { formatDay, formatLongDate } from '@/lib/format';
import { formatBodyWeight, formatWeightChange, rangeStats, trendInRange, WEIGHT_RANGES, weightSummary, type WeightEntry, type WeightRange } from '@/lib/weight';
import { fonts, radius, space, useTheme } from '@/theme';

/** Body weight: this morning's weigh-in, the 7-day trend, and every entry. No goals: the app logs, it never plans. */
export default function Weight() {
  const { c } = useTheme();
  const today = toLocalDate(new Date(useNow(60_000)));
  const units = useLive((r) => r.settings.get().units);
  const entries = useLive((r) => r.weight.all());
  const [range, setRange] = useState<WeightRange>('3M');
  const [sheet, setSheet] = useState<{ editing: WeightEntry | null } | null>(null);

  const s = weightSummary(entries, today);
  const points = trendInRange(entries, range, today);
  const stats = rangeStats(points);
  const list = [...points].reverse();
  const open = (editing: WeightEntry | null = null) => setSheet({ editing });

  return (
    <Screen back eyebrow="Body" title="Weight">
      {!s.latest ? (
        <EmptyState title="No weigh-ins yet" body="Weigh yourself in the morning, before breakfast, and log it here. Your 7-day average shows the trend.">
          <Button label="Log weight" icon="plus" onPress={() => open()} />
        </EmptyState>
      ) : (
        <>
          <Card style={styles.summary}>
            <Text variant="overline" color="accentText">
              {s.today ? 'Today' : `Last weigh-in · ${formatDay(s.latest.date)}`}
            </Text>
            <Text style={[styles.big, { color: c.ink }]} numeric accessibilityRole="header">
              {formatBodyWeight(s.latest.kg, units)}
            </Text>
            <View style={styles.facts}>
              <Fact label="7-day avg" value={s.average == null ? '–' : formatBodyWeight(s.average, units)} />
              <Fact label="7 days" value={s.change7 == null ? '–' : formatWeightChange(s.change7, units)} />
              <Fact label="30 days" value={s.change30 == null ? '–' : formatWeightChange(s.change30, units)} />
            </View>
            {s.today ? (
              <Button label="Edit today’s weight" kind="secondary" icon="edit" onPress={() => open(s.today)} />
            ) : (
              <Button label="Log today’s weight" icon="plus" onPress={() => open()} />
            )}
          </Card>

          <SectionTitle>Trend</SectionTitle>
          <SegmentedControl label="Range" value={range} options={WEIGHT_RANGES.map((r) => ({ value: r, label: r === 'All' ? 'All' : r }))} onChange={setRange} />
          <Card style={styles.chart}>
            {points.length ? (
              <WeightChart key={range} points={points} units={units} />
            ) : (
              <Text color="muted">No weigh-ins in this range.</Text>
            )}
          </Card>
          {points.length ? (
            <View style={styles.tiles}>
              <Tile label="Change" value={stats.change == null ? '–' : formatWeightChange(stats.change, units)} a11y={stats.change == null ? 'Change: needs two weigh-ins' : undefined} />
              <Tile label="Lowest" value={stats.lowest ? formatBodyWeight(stats.lowest.kg, units) : '–'} />
              <Tile label="Highest" value={stats.highest ? formatBodyWeight(stats.highest.kg, units) : '–'} />
            </View>
          ) : null}
          <Text variant="caption" color="muted" style={styles.note}>
            Daily weight moves with water, salt and food. The 7-day average (the line) shows where it’s heading.
          </Text>

          {list.length ? (
            <>
              <SectionTitle>Weigh-ins</SectionTitle>
              <Card padded={false} style={styles.list}>
                {list.map((p, i) => (
                  <View key={p.date}>
                    {i ? <Divider inset={space.md} /> : null}
                    <Pressable
                      onPress={() => open({ date: p.date, kg: p.kg })}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatLongDate(p.date)}: ${formatBodyWeight(p.kg, units)}. Edit`}
                      style={(st) => [styles.row, { backgroundColor: (st as { hovered?: boolean }).hovered ? c.raised : 'transparent', opacity: st.pressed ? 0.7 : 1 }]}
                    >
                      <Text style={[styles.rowDate, { color: c.ink }]}>{p.date === today ? 'Today' : formatDay(p.date)}</Text>
                      <Text variant="caption" color="muted" numeric>
                        avg {formatBodyWeight(p.avg, units)}
                      </Text>
                      <Text style={[styles.rowValue, { color: c.ink }]} numeric>
                        {formatBodyWeight(p.kg, units)}
                      </Text>
                      <Icon name="forward" size={18} color={c.muted} />
                    </Pressable>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}
      <WeightSheet visible={!!sheet} editing={sheet?.editing} onClose={() => setSheet(null)} />
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.factValue, { color: c.ink }]} numeric numberOfLines={1}>
        {value}
      </Text>
      <Text variant="overline" color="muted" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function Tile({ label, value, a11y }: { label: string; value: string; a11y?: string }) {
  const { c } = useTheme();
  return (
    <Card style={styles.tile} accessible accessibilityLabel={a11y ?? `${label}: ${value}`}>
      <Text style={[styles.factValue, { color: c.ink }]} numeric numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="overline" color="muted">
        {label}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.sm },
  big: { fontFamily: fonts.cond800i, fontSize: 56, lineHeight: 58 },
  facts: { flexDirection: 'row', gap: space.sm, marginBottom: space.xs },
  fact: { flex: 1, gap: 2 },
  factValue: { fontFamily: fonts.cond700, fontSize: 20, lineHeight: 24 },
  chart: { marginTop: space.sm },
  tiles: { flexDirection: 'row', gap: space.xs, marginTop: space.sm },
  tile: { flex: 1, gap: 2, paddingHorizontal: space.sm, borderRadius: radius.card },
  note: { marginTop: space.sm },
  list: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingHorizontal: space.md },
  rowDate: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 16 },
  rowValue: { fontFamily: fonts.cond700, fontSize: 20, minWidth: 74, textAlign: 'right' },
});
