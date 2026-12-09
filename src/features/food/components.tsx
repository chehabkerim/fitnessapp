// Shared pieces of the food screens.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, SegmentedControl, Text } from '@/components';
import type { FoodRow } from '@/db';
import { MEAL_LABELS, MEALS, type FoodUnit, type Meal } from '@/lib/domain';
import { formatGrams, formatKcal, macroSplit, type Nutrients } from '@/lib/nutrition';
import { fonts, space, useTheme } from '@/theme';

export const parseMeal = (v: string | undefined): Meal => (MEALS as readonly string[]).includes(v ?? '') ? (v as Meal) : 'breakfast';

/** "375 kcal per 100 g", "220 kcal per bar", "220 kcal per serving". */
export function foodBasisLabel(f: Pick<FoodRow, 'basis' | 'measure' | 'kcal' | 'servingLabel'>): string {
  if (f.basis === 'per100') return `${formatKcal(f.kcal)} kcal per 100 ${f.measure}`;
  const label = f.servingLabel && !/^\d/.test(f.servingLabel) ? f.servingLabel : 'serving';
  return `${formatKcal(f.kcal)} kcal per ${label}`;
}

export const unitLabel = (unit: FoodUnit) => (unit === 'g' ? 'Grams' : unit === 'ml' ? 'Millilitres' : 'Servings');

/** What a food's calories are given per: "per 100 g", "per 1 bar", "per serving". */
export function foodPerLabel(f: Pick<FoodRow, 'basis' | 'measure' | 'servingLabel'>): string {
  if (f.basis === 'per100') return `per 100 ${f.measure}`;
  return `per ${f.servingLabel && !/^\d/.test(f.servingLabel) ? f.servingLabel : 'serving'}`;
}

/**
 * A food in a list (several sit in one Card, padded={false}): name, brand, and its calories on the right with
 * what they're given per. `first` leaves out the divider above it.
 */
export function FoodListRow({ food, onPress, first }: { food: Pick<FoodRow, 'name' | 'brand' | 'basis' | 'measure' | 'kcal' | 'servingLabel'>; onPress: () => void; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View>
      {first ? null : <View style={[styles.divider, { backgroundColor: c.line }]} />}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${food.name}${food.brand ? `, ${food.brand}` : ''}, ${foodBasisLabel(food)}`}
        style={(s) => [styles.row, { backgroundColor: s.pressed || (s as { hovered?: boolean }).hovered ? c.raised : 'transparent' }]}
      >
        <View style={styles.flex}>
          <Text variant="label" numberOfLines={2}>
            {food.name}
          </Text>
          {food.brand ? (
            <Text variant="caption" color="muted" numberOfLines={1}>
              {food.brand}
            </Text>
          ) : null}
        </View>
        <View style={styles.kcalCol}>
          <Text style={[styles.rowKcal, { color: c.ink }]} numeric>
            {formatKcal(food.kcal)}
            <Text variant="caption" color="muted">
              {' '}
              kcal
            </Text>
          </Text>
          <Text variant="caption" color="muted" numberOfLines={1}>
            {foodPerLabel(food)}
          </Text>
        </View>
        <Icon name="forward" size={16} color={c.muted} />
      </Pressable>
    </View>
  );
}

/** The bar under a form screen holding its main button (safe-area aware). */
export function FooterBar({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: insets.bottom + space.md }]}>{children}</View>;
}

export function MealPicker({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) {
  return <SegmentedControl<Meal> label="Meal" value={value} options={MEALS.map((m) => ({ value: m, label: MEAL_LABELS[m] }))} onChange={onChange} />;
}

/** Big kcal plus protein / carbs / fat, each with its share of energy as a thin bar. */
export function NutrientSummary({ n, label = 'kcal' }: { n: Nutrients; label?: string }) {
  const { c } = useTheme();
  const split = macroSplit(n);
  const macros: { key: 'protein' | 'carbs' | 'fat'; name: string }[] = [
    { key: 'protein', name: 'Protein' },
    { key: 'carbs', name: 'Carbs' },
    { key: 'fat', name: 'Fat' },
  ];
  return (
    <View style={styles.summary}>
      <View style={styles.kcalRow} accessible accessibilityLabel={`${formatKcal(n.kcal)} ${label === 'kcal' ? 'kilocalories' : label}`}>
        <Text style={[styles.kcal, { color: c.ink }]} numeric>
          {formatKcal(n.kcal)}
        </Text>
        <Text variant="overline" color="muted">
          {label}
        </Text>
      </View>
      <View style={styles.macros}>
        {macros.map((m) => {
          const share = split?.[m.key] ?? 0;
          return (
            <View key={m.key} style={styles.macro} accessible accessibilityLabel={`${m.name}: ${formatGrams(n[m.key])} grams${split ? `, ${Math.round(share * 100)}% of energy` : ''}`}>
              <Text style={[styles.grams, { color: c.ink }]} numeric>
                {formatGrams(n[m.key])}
                <Text variant="caption" color="muted">
                  {n[m.key] == null ? '' : ' g'}
                </Text>
              </Text>
              <View style={[styles.track, { backgroundColor: c.raised }]}>
                {share > 0 ? <View style={[styles.fill, { width: `${Math.max(4, share * 100)}%`, backgroundColor: c.accent }]} /> : null}
              </View>
              <Text variant="overline" color="muted">
                {m.name}
                {split ? ` ${Math.round(share * 100)}%` : ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { minHeight: 64, paddingVertical: space.sm, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  kcalCol: { alignItems: 'flex-end', maxWidth: 130 },
  rowKcal: { fontFamily: fonts.cond700, fontSize: 20, lineHeight: 24 },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  summary: { gap: space.md },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  kcal: { fontFamily: fonts.cond800i, fontSize: 56, lineHeight: 58 },
  macros: { flexDirection: 'row', gap: space.md },
  macro: { flex: 1, gap: 4 },
  grams: { fontFamily: fonts.cond700, fontSize: 24, lineHeight: 28 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});
