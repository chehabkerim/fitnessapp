import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, NumberInput, Screen, SegmentedControl, Text, Toggle } from '@/components';
import { FoodUnitError, useLive, useRepos, type FoodEntryRow, type FoodRow } from '@/db';
import { foodBasisLabel, MealPicker, NutrientSummary, parseMeal, unitLabel, FooterBar } from '@/features/food/components';
import { toLocalDate } from '@/lib/dates';
import { MEAL_LABELS, type FoodUnit, type Meal } from '@/lib/domain';
import { defaultAmount, nutrientsFor, scaleNutrients, unitsFor, type Nutrients } from '@/lib/nutrition';
import { parseDecimal } from '@/lib/units';
import { space } from '@/theme';

/** Log a food (?id=&meal=&date=) or edit a logged entry (?entry=). */
export default function FoodItem() {
  const params = useLocalSearchParams<{ id?: string; entry?: string; meal?: string; date?: string }>();
  const entry = useLive((r) => (params.entry ? r.diary.get(Number(params.entry)) : undefined), [params.entry]);
  const foodId = params.id ? Number(params.id) : (entry?.foodId ?? null);
  const food = useLive((r) => (foodId != null ? r.foods.get(foodId) : undefined), [foodId]);
  if (params.entry && !entry) return <Gone />;
  if (!params.entry && !food) return <Gone />;
  return <ItemForm key={params.entry ?? params.id} food={food} entry={entry} meal={parseMeal(entry?.meal ?? params.meal)} date={entry?.date ?? params.date ?? toLocalDate()} />;
}

function Gone() {
  return (
    <Screen back title="Food">
      <Text color="muted">This food or entry no longer exists.</Text>
    </Screen>
  );
}

function ItemForm({ food, entry, meal: initialMeal, date }: { food?: FoodRow; entry?: FoodEntryRow; meal: Meal; date: string }) {
  const router = useRouter();
  const repos = useRepos();
  const start = entry ? { amount: entry.amount, unit: entry.unit } : defaultAmount(food!);
  const [amountText, setAmountText] = useState(String(start.amount));
  const [unit, setUnit] = useState<FoodUnit>(start.unit);
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parseDecimal(amountText);
  const units = food ? unitsFor(food) : [entry!.unit];
  const n: Nutrients | null =
    amount == null || amount <= 0
      ? null
      : food
        ? nutrientsFor(food, amount, unit)
        : entry!.amount > 0
          ? scaleNutrients(entry!, amount / entry!.amount)
          : null;
  const name = entry?.name ?? food!.name;
  const brand = entry?.brand ?? food?.brand;
  const servingNote = food?.servingLabel && unit === 'serving' ? `1 serving = ${food.servingLabel}` : null;

  const save = () => {
    if (amount == null || amount <= 0) return;
    try {
      if (entry) repos.diary.update(entry.id, { amount, unit, meal });
      else repos.diary.add({ date, meal, foodId: food!.id, amount, unit });
      // Back to the day: from search/scan that's two or three screens up.
      if (router.canDismiss()) router.dismissTo('/food');
      else router.replace('/food');
    } catch (e) {
      setError(e instanceof FoodUnitError ? e.message : 'Couldn’t save this entry.');
    }
  };

  return (
    <Screen
      back
      title={name}
      footer={<FooterBar><Button label={entry ? 'Save' : `Add to ${MEAL_LABELS[meal]}`} disabled={!n} onPress={save} /></FooterBar>}
    >
      {brand ? (
        <Text color="muted" style={styles.brand}>
          {brand}
        </Text>
      ) : null}

      <Card style={styles.card}>
        {n ? <NutrientSummary n={n} /> : <Text color="muted">Enter an amount to see calories and macros.</Text>}
      </Card>

      <View style={styles.amountRow}>
        <NumberInput key={unit} label={`Amount in ${unitLabel(unit).toLowerCase()}`} value={amountText} onChangeText={setAmountText} decimal style={styles.amount} />
        {units.length > 1 ? (
          <View style={styles.flex}>
            <SegmentedControl<FoodUnit> label="Unit" value={unit} options={units.map((u) => ({ value: u, label: unitLabel(u) }))} onChange={(u) => {
              // Switching unit keeps the same quantity of food.
              if (food && amount && amount > 0) {
                const g = unit === 'serving' ? amount * (food.servingSize ?? 0) : amount;
                setAmountText(String(u === 'serving' ? Math.round((g / (food.servingSize || 1)) * 100) / 100 : Math.round(g)));
              }
              setUnit(u);
            }} />
          </View>
        ) : (
          <Text variant="label" color="muted" style={styles.flex}>
            {unitLabel(unit)}
          </Text>
        )}
      </View>
      {servingNote ? (
        <Text variant="caption" color="muted">
          {servingNote}
        </Text>
      ) : null}
      {food ? (
        <Text variant="caption" color="muted" style={styles.basis}>
          {foodBasisLabel(food)}
        </Text>
      ) : entry ? (
        <Text variant="caption" color="muted" style={styles.basis}>
          {entry.foodId == null ? 'Logged without a saved food: changing the amount scales what you logged.' : ''}
        </Text>
      ) : null}
      {error ? (
        <Text color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Text variant="overline" color="muted" style={styles.section}>
        Meal
      </Text>
      <MealPicker value={meal} onChange={setMeal} />

      {food ? (
        <View style={styles.toggleRow}>
          <Text variant="label" style={styles.flex}>
            Favourite
          </Text>
          <Toggle label="Favourite" value={food.isFavourite} onChange={(v) => repos.foods.setFavourite(food.id, v)} />
        </View>
      ) : null}

      <View style={styles.links}>
        {food ? <Button label="Edit food" kind="link" onPress={() => router.push({ pathname: '/food/edit', params: { id: String(food.id) } })} /> : null}
        {entry ? <Button label="Delete entry" kind="danger" compact onPress={() => setConfirmDelete(true)} /> : null}
      </View>

      <ActionSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this entry?"
        message={`${name} will be removed from ${MEAL_LABELS[entry?.meal ?? meal].toLowerCase()}.`}
        actions={[
          {
            label: 'Delete entry',
            destructive: true,
            onPress: () => {
              repos.diary.remove(entry!.id);
              router.back();
            },
          },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  brand: { marginTop: -space.xs, marginBottom: space.sm },
  card: { marginBottom: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  amount: { width: 120 },
  basis: { marginTop: space.xs },
  section: { marginTop: space.lg, marginBottom: space.xs },
  toggleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, marginTop: space.md },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.lg },
});
