import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';

import { Button, NumberInput, Screen, Text } from '@/components';
import { useRepos } from '@/db';
import { MealPicker, parseMeal, FooterBar } from '@/features/food/components';
import { toLocalDate } from '@/lib/dates';
import type { Meal } from '@/lib/domain';
import { parseDecimal } from '@/lib/units';
import { fonts, radius, space, useTheme } from '@/theme';

/** Log calories (and macros if known) without a food: a restaurant meal, a guess. */
export default function QuickAdd() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const router = useRouter();
  const repos = useRepos();
  const { c } = useTheme();
  const [meal, setMeal] = useState<Meal>(parseMeal(params.meal));
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const kcalValue = parseDecimal(kcal);
  const valid = kcalValue != null && kcalValue >= 0;
  const [tried, setTried] = useState(false);

  const save = () => {
    Keyboard.dismiss();
    setTried(true);
    if (!valid) return;
    repos.diary.quickAdd({ date: params.date ?? toLocalDate(), meal, name, kcal: kcalValue!, protein: parseDecimal(protein), carbs: parseDecimal(carbs), fat: parseDecimal(fat) });
    if (router.canDismiss()) router.dismissTo('/food');
    else router.replace('/food');
  };

  const row = (label: string, value: string, set: (v: string) => void) => (
    <View style={styles.numRow}>
      <Text variant="label" style={styles.flex}>
        {label}
      </Text>
      <NumberInput label={label} value={value} onChangeText={set} decimal style={styles.num} />
    </View>
  );

  return (
    <Screen back title="Quick add" footer={
        <FooterBar>
          {tried && !valid ? (
            <Text color="danger" style={styles.problem} accessibilityLiveRegion="polite">
              Enter the calories to add this.
            </Text>
          ) : null}
          <Button label="Add" onPress={save} />
        </FooterBar>
      }
    >
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="What was it? (optional)"
        placeholderTextColor={c.muted}
        accessibilityLabel="Name (optional)"
        style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
      />
      <View style={styles.gap}>
        {row('Calories (kcal)', kcal, setKcal)}
        {row('Protein (g, optional)', protein, setProtein)}
        {row('Carbs (g, optional)', carbs, setCarbs)}
        {row('Fat (g, optional)', fat, setFat)}
      </View>
      <Text variant="overline" color="muted" style={styles.section}>
        Meal
      </Text>
      <MealPicker value={meal} onChange={setMeal} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.sm, marginTop: space.md },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontFamily: fonts.body, fontSize: 16 },
  numRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56 },
  num: { width: 120 },
  section: { marginTop: space.lg, marginBottom: space.xs },
  problem: { marginBottom: space.xs },
});
