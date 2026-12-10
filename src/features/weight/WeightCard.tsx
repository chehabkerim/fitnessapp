// The weight summary used on Home (a half-width tile) and Progress (a full-width row). Opens /weight; until
// today is logged it carries a Log button that opens the weigh-in sheet.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Icon, Text } from '@/components';
import { useLive } from '@/db';
import { formatDay } from '@/lib/format';
import { unitLabel } from '@/lib/units';
import { bodyWeightValue, formatBodyWeight, formatWeightChange, trendInRange, weightSummary } from '@/lib/weight';
import { fonts, space, useTheme } from '@/theme';

import { Sparkline } from './charts';
import { WeightSheet } from './WeightSheet';

export function WeightCard({ today, wide }: { today: string; wide?: boolean }) {
  const { c } = useTheme();
  const router = useRouter();
  const units = useLive((r) => r.settings.get().units);
  const entries = useLive((r) => r.weight.all());
  const [logging, setLogging] = useState(false);
  const s = weightSummary(entries, today);
  const recent = trendInRange(entries, '1M', today);

  const detail = !s.latest
    ? 'Log a morning weigh-in'
    : !s.today
      ? `Last: ${formatDay(s.latest.date)}`
      : s.change7 != null
        ? `${formatWeightChange(s.change7, units)} in 7 days`
        : 'Logged today';
  const label = s.latest ? `Body weight: ${formatBodyWeight(s.latest.kg, units)}. ${detail}. Open weight` : 'Body weight: no weigh-ins yet. Open weight';

  const value = s.latest ? (
    <Text style={[wide ? styles.valueWide : styles.value, { color: c.ink }]} numeric numberOfLines={1}>
      {bodyWeightValue(s.latest.kg, units).toFixed(1)}
      <Text variant="label" color="muted">
        {` ${unitLabel(units)}`}
      </Text>
    </Text>
  ) : null;

  return (
    <Card style={[styles.card, !wide && styles.tile]}>
      <Pressable
        onPress={() => router.push('/weight')}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={(st) => [wide ? styles.wideBody : styles.body, { opacity: st.pressed ? 0.7 : 1 }]}
      >
        <View style={wide ? styles.flex : undefined}>
          <View style={styles.head}>
            <Icon name="scale" size={18} color={c.accent} />
            <Text variant="overline" color="muted" style={styles.flex}>
              Weight
            </Text>
            {!wide ? <Icon name="forward" size={16} color={c.muted} /> : null}
          </View>
          {value}
          <Text variant="caption" color="muted" numeric numberOfLines={1}>
            {detail}
          </Text>
        </View>
        {recent.length > 1 ? (
          <View style={wide ? styles.sparkWide : styles.spark}>
            <Sparkline points={recent} units={units} />
          </View>
        ) : null}
        {wide ? <Icon name="forward" size={18} color={c.muted} /> : null}
      </Pressable>
      {!s.today ? <Button label={s.latest ? 'Log today' : 'Log weight'} kind="accent" icon="plus" compact onPress={() => setLogging(true)} /> : null}
      <WeightSheet visible={logging} onClose={() => setLogging(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.sm },
  tile: { flex: 1, justifyContent: 'space-between' },
  body: { gap: space.xs },
  wideBody: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  value: { fontFamily: fonts.cond800i, fontSize: 34, lineHeight: 38 },
  valueWide: { fontFamily: fonts.cond800i, fontSize: 30, lineHeight: 34 },
  spark: { marginTop: space.xs },
  sparkWide: { width: 96 },
});
