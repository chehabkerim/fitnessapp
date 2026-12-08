import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';

import { ActionSheet, Button, NumberInput, Screen, SegmentedControl, Text } from '@/components';
import { useLive, useRepos, type FoodRow } from '@/db';
import { FooterBar } from '@/features/food/components';
import type { MeasureUnit, NutritionBasis } from '@/lib/domain';
import { normaliseBarcode, type FoodInput } from '@/lib/nutrition';
import { parseDecimal } from '@/lib/units';
import { fonts, radius, space, useTheme } from '@/theme';

type Per = '100g' | '100ml' | 'serving';

/** Create a food (?barcode=&name=&meal=&date= prefill; logs it next when meal/date are given) or edit one (?id=). */
export default function EditFood() {
  const params = useLocalSearchParams<{ id?: string; barcode?: string; name?: string; meal?: string; date?: string }>();
  const existing = useLive((r) => (params.id ? r.foods.get(Number(params.id)) : undefined), [params.id]);
  if (params.id && !existing) return null;
  return <FoodForm key={params.id ?? 'new'} existing={existing} prefill={params} />;
}

const text = (v: number | null | undefined) => (v == null ? '' : String(Math.round(v * 100) / 100));

function FoodForm({ existing, prefill }: { existing?: FoodRow; prefill: { barcode?: string; name?: string; meal?: string; date?: string } }) {
  const router = useRouter();
  const repos = useRepos();
  const { c } = useTheme();
  const [name, setName] = useState(existing?.name ?? prefill.name ?? '');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [barcode, setBarcode] = useState(existing?.barcode ?? prefill.barcode ?? '');
  const [per, setPer] = useState<Per>(existing ? (existing.basis === 'serving' ? 'serving' : existing.measure === 'ml' ? '100ml' : '100g') : '100g');
  const [measure, setMeasure] = useState<MeasureUnit>(existing?.measure ?? 'g');
  const [servingSize, setServingSize] = useState(text(existing?.servingSize));
  const [servingLabel, setServingLabel] = useState(existing?.servingLabel ?? '');
  const [kcal, setKcal] = useState(text(existing?.kcal));
  const [protein, setProtein] = useState(text(existing?.protein));
  const [carbs, setCarbs] = useState(text(existing?.carbs));
  const [fat, setFat] = useState(text(existing?.fat));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const kcalValue = parseDecimal(kcal);
  const code = barcode.trim() ? normaliseBarcode(barcode) : null;
  const taken = useLive((r) => (code ? r.foods.byBarcode(code) : undefined), [code]);
  const barcodeError = barcode.trim() && !code ? 'That doesn’t look like a barcode.' : taken && taken.id !== existing?.id ? `This barcode is already ${taken.name}.` : null;
  // What's still needed, shown when Save is pressed (the button is never silently disabled).
  const missing = [!name.trim() ? 'a name' : null, kcalValue == null || kcalValue < 0 ? 'the calories' : null].filter((x): x is string => !!x);
  const [tried, setTried] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const problem = missing.length ? `Add ${missing.join(' and ')} to save.` : barcodeError ?? saveError;
  const unitWord = per === '100ml' ? 'ml' : per === '100g' ? 'g' : measure;
  const basisLabel = per === 'serving' ? 'one serving' : `100 ${unitWord}`;

  const save = () => {
    Keyboard.dismiss();
    setTried(true);
    setSaveError(null);
    if (missing.length || barcodeError) return;
    try {
      saveFood();
    } catch (e) {
      setSaveError(`Couldn’t save this food: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const saveFood = () => {
    const basis: NutritionBasis = per === 'serving' ? 'serving' : 'per100';
    const input: FoodInput = {
      barcode: code,
      name: name.trim(),
      brand: brand.trim() || null,
      basis,
      measure: per === '100ml' ? 'ml' : per === '100g' ? 'g' : measure,
      servingSize: parseDecimal(servingSize),
      servingLabel: servingLabel.trim() || null,
      kcal: kcalValue!,
      protein: parseDecimal(protein),
      carbs: parseDecimal(carbs),
      fat: parseDecimal(fat),
    };
    if (existing) {
      repos.foods.update(existing.id, input);
      router.back();
      return;
    }
    const id = repos.foods.create(input);
    // Creating while adding to a meal: go straight on to logging it.
    if (prefill.meal && prefill.date) router.replace({ pathname: '/food/item', params: { id: String(id), meal: prefill.meal, date: prefill.date } });
    else router.back();
  };

  const field = (label: string, value: string, set: (v: string) => void, opts: { placeholder?: string; numeric?: boolean } = {}) =>
    opts.numeric ? (
      <View style={styles.numRow}>
        <Text variant="label" style={styles.flex}>
          {label}
        </Text>
        <NumberInput label={label} value={value} onChangeText={set} decimal style={styles.num} />
      </View>
    ) : (
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={opts.placeholder ?? label}
        placeholderTextColor={c.muted}
        accessibilityLabel={label}
        style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
      />
    );

  return (
    <Screen back title={existing ? 'Edit food' : 'New food'} footer={
        <FooterBar>
          {tried && problem ? (
            <Text color="danger" style={styles.problem} accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button label="Save food" onPress={save} />
        </FooterBar>
      }
    >
      <Text variant="overline" color="muted">
        Name
      </Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g. Protein bar"
        placeholderTextColor={c.muted}
        accessibilityLabel="Food name"
        style={[styles.name, { color: c.ink, borderBottomColor: tried && !name.trim() ? c.danger : c.line }]}
      />
      <View style={styles.gap}>
        {field('Brand (optional)', brand, setBrand)}
        <TextInput
          value={barcode}
          onChangeText={setBarcode}
          placeholder="Barcode (optional)"
          placeholderTextColor={c.muted}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityLabel="Barcode (optional)"
          style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
        />
        {barcodeError ? <Text color="danger">{barcodeError}</Text> : null}
      </View>

      <Text variant="overline" color="muted" style={styles.section}>
        Nutrition per
      </Text>
      <SegmentedControl<Per>
        label="Nutrition per"
        value={per}
        options={[
          { value: '100g', label: '100 g' },
          { value: '100ml', label: '100 ml' },
          { value: 'serving', label: 'Serving' },
        ]}
        onChange={setPer}
      />
      <Text variant="caption" color="muted" style={styles.hint}>
        Copy the values from the label for {basisLabel}.
      </Text>
      <View style={styles.gap}>
        {field('Calories (kcal)', kcal, setKcal, { numeric: true })}
        {field('Protein (g)', protein, setProtein, { numeric: true })}
        {field('Carbs (g)', carbs, setCarbs, { numeric: true })}
        {field('Fat (g)', fat, setFat, { numeric: true })}
      </View>

      <Text variant="overline" color="muted" style={styles.section}>
        Serving (optional)
      </Text>
      {per === 'serving' ? (
        <SegmentedControl<MeasureUnit> label="Serving measured in" value={measure} options={[{ value: 'g', label: 'Grams' }, { value: 'ml', label: 'Millilitres' }]} onChange={setMeasure} />
      ) : null}
      <View style={styles.gap}>
        {field(`Serving size (${unitWord})`, servingSize, setServingSize, { numeric: true })}
        {field('Serving name', servingLabel, setServingLabel, { placeholder: 'Serving name, e.g. 1 bar' })}
      </View>
      <Text variant="caption" color="muted" style={styles.hint}>
        With a serving size you can log in servings and in {unitWord}.
      </Text>

      {existing ? <Button label="Delete food" kind="danger" compact onPress={() => setConfirmDelete(true)} style={styles.delete} /> : null}
      <ActionSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this food?"
        message="Anything you've already logged with it stays in your log."
        actions={[
          {
            label: 'Delete food',
            destructive: true,
            onPress: () => {
              repos.foods.remove(existing!.id);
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
  name: { fontFamily: fonts.cond800i, fontSize: 30, lineHeight: 36, borderBottomWidth: 1, paddingVertical: space.xs, minHeight: 48, marginBottom: space.md },
  gap: { gap: space.sm },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontFamily: fonts.body, fontSize: 16 },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56 },
  num: { width: 120 },
  section: { marginTop: space.lg, marginBottom: space.xs },
  hint: { marginVertical: space.xs },
  delete: { marginTop: space.xl, alignSelf: 'flex-start' },
  problem: { marginBottom: space.xs },
});
