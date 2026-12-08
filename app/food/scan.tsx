import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button, Card, Screen, Text } from '@/components';
import { useRepos } from '@/db';
import { BarcodeScanner } from '@/features/food/BarcodeScanner';
import { parseMeal } from '@/features/food/components';
import { toLocalDate } from '@/lib/dates';
import { MEAL_LABELS } from '@/lib/domain';
import { FoodApiError, foodApi } from '@/platform/foodApi';
import { space } from '@/theme';

type State =
  | { kind: 'scanning' }
  | { kind: 'looking'; code: string }
  | { kind: 'not_found'; code: string }
  | { kind: 'incomplete'; code: string; name: string | null }
  | { kind: 'error'; code: string; offline: boolean; message: string };

/** Scan a barcode: your saved foods first, then Open Food Facts; not found → create it with the barcode filled in. */
export default function ScanFood() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const meal = parseMeal(params.meal);
  const date = params.date ?? toLocalDate();
  const router = useRouter();
  const repos = useRepos();
  const [state, setState] = useState<State>({ kind: 'scanning' });

  const openFood = (id: number) => router.replace({ pathname: '/food/item', params: { id: String(id), meal, date } });
  const create = (code: string, name?: string | null) => router.replace({ pathname: '/food/edit', params: { barcode: code, meal, date, ...(name ? { name } : {}) } });

  const lookup = async (code: string) => {
    const saved = repos.foods.byBarcode(code);
    if (saved) return openFood(saved.id);
    setState({ kind: 'looking', code });
    try {
      const r = await foodApi.lookup(code);
      if (r.status === 'found') return openFood(repos.foods.saveFromOff(r.food));
      setState(r.status === 'incomplete' ? { kind: 'incomplete', code, name: r.name } : { kind: 'not_found', code });
    } catch (e) {
      setState({ kind: 'error', code, offline: e instanceof FoodApiError && e.kind === 'offline', message: e instanceof FoodApiError ? e.message : 'Open Food Facts didn’t answer. Try again in a moment.' });
    }
  };

  const again = <Button label="Scan another" kind="secondary" onPress={() => setState({ kind: 'scanning' })} />;

  return (
    <Screen back title="Scan barcode" eyebrow={`Add to ${MEAL_LABELS[meal]}`}>
      <BarcodeScanner onCode={lookup} paused={state.kind !== 'scanning'} />
      {state.kind !== 'scanning' ? (
        <Card style={styles.result} accessibilityLiveRegion="polite">
          {state.kind === 'looking' ? (
            <Text>Looking up {state.code}…</Text>
          ) : state.kind === 'not_found' ? (
            <>
              <Text variant="subheading">Not in Open Food Facts</Text>
              <Text color="muted">No product has barcode {state.code} yet. If those digits don’t match the ones under the barcode, scan again; otherwise create it from the label and it’s saved for next time.</Text>
              <Button label="Create this food" onPress={() => create(state.code)} />
              {again}
            </>
          ) : state.kind === 'incomplete' ? (
            <>
              <Text variant="subheading">{state.name ?? 'Found it'}, without nutrition</Text>
              <Text color="muted">Open Food Facts knows this product but not its calories. Add them from the label.</Text>
              <Button label="Add the nutrition" onPress={() => create(state.code, state.name)} />
              {again}
            </>
          ) : (
            <>
              <Text variant="subheading">{state.offline ? 'No connection' : 'Couldn’t look it up'}</Text>
              <Text color="muted">{state.offline ? 'Barcodes you’ve scanned before work offline; new ones need a connection.' : state.message}</Text>
              <Button label="Try again" onPress={() => void lookup(state.code)} />
              <Button label="Create it yourself" kind="secondary" onPress={() => create(state.code)} />
            </>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  result: { marginTop: space.md, gap: space.sm },
});
