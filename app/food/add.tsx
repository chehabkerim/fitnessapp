import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Icon, Screen, SegmentedControl, Text } from '@/components';
import { useLive, useRepos, type FoodRow } from '@/db';
import { FoodListRow, parseMeal } from '@/features/food/components';
import { toLocalDate } from '@/lib/dates';
import { MEAL_LABELS } from '@/lib/domain';
import type { FoodInput } from '@/lib/nutrition';
import { FoodApiError, foodApi } from '@/platform/foodApi';
import { fonts, radius, space, useTheme } from '@/theme';

type ListKind = 'recent' | 'favourites' | 'mine';
type Online = { state: 'idle' } | { state: 'loading'; query: string } | { state: 'done'; query: string; results: FoodInput[] } | { state: 'error'; query: string; message: string };

export default function AddFood() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const meal = parseMeal(params.meal);
  const date = params.date ?? toLocalDate();
  const router = useRouter();
  const repos = useRepos();
  const { c } = useTheme();
  const [query, setQuery] = useState('');
  const [list, setList] = useState<ListKind>('recent');
  const [online, setOnline] = useState<Online>({ state: 'idle' });

  const q = query.trim();
  const local = useLive((r) => (q ? r.foods.search(q) : list === 'recent' ? r.foods.recents() : list === 'favourites' ? r.foods.favourites() : r.foods.mine()), [q, list]);
  const go = (pathname: string, extra: Record<string, string> = {}) => router.push({ pathname: pathname as never, params: { meal, date, ...extra } });
  const open = (food: FoodRow) => go('/food/item', { id: String(food.id) });

  const searchOnline = async () => {
    if (!q) return;
    setOnline({ state: 'loading', query: q });
    try {
      const results = await foodApi.search(q);
      setOnline({ state: 'done', query: q, results });
    } catch (e) {
      const message = e instanceof FoodApiError && e.kind === 'offline' ? 'No connection. Your saved foods still work offline.' : 'Open Food Facts didn’t answer. Try again in a moment.';
      setOnline({ state: 'error', query: q, message });
    }
  };

  const pickOnline = (food: FoodInput) => {
    const id = repos.foods.saveFromOff(food);
    go('/food/item', { id: String(id) });
  };

  const emptyText = q
    ? 'None of your foods match.'
    : list === 'recent'
      ? 'Foods you log show up here.'
      : list === 'favourites'
        ? 'Mark a food as a favourite to keep it here.'
        : 'Foods you create show up here.';

  return (
    <Screen back title={`Add to ${MEAL_LABELS[meal]}`}>
      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Icon name="search" size={20} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            if (online.state !== 'idle' && online.query !== t.trim()) setOnline({ state: 'idle' });
          }}
          onSubmitEditing={searchOnline}
          returnKeyType="search"
          placeholder="Search foods"
          placeholderTextColor={c.muted}
          accessibilityLabel="Search foods"
          autoFocus
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      <View style={styles.actions}>
        <Button label="Scan barcode" icon="camera" kind="secondary" compact onPress={() => go('/food/scan')} />
        <Button label="Quick add" kind="secondary" compact onPress={() => go('/food/quick')} />
        <Button label="New food" icon="plus" kind="secondary" compact onPress={() => go('/food/edit')} />
      </View>

      {!q ? (
        <SegmentedControl<ListKind>
          label="Show"
          value={list}
          options={[
            { value: 'recent', label: 'Recent' },
            { value: 'favourites', label: 'Favourites' },
            { value: 'mine', label: 'My foods' },
          ]}
          onChange={setList}
        />
      ) : (
        <Text variant="overline" color="muted" style={styles.heading}>
          Your foods
        </Text>
      )}
      <View style={styles.list}>
        {local.length ? local.map((f) => <FoodListRow key={f.id} food={f} onPress={() => open(f)} />) : <Text color="muted" style={styles.empty}>{emptyText}</Text>}
      </View>

      {q ? (
        <View style={styles.onlineBlock}>
          <Text variant="overline" color="muted" style={styles.heading}>
            Open Food Facts
          </Text>
          {online.state === 'idle' ? (
            <Button label={`Search Open Food Facts for “${q}”`} kind="secondary" onPress={searchOnline} />
          ) : online.state === 'loading' ? (
            <Text color="muted" accessibilityLiveRegion="polite">
              Searching…
            </Text>
          ) : online.state === 'error' ? (
            <View style={styles.gap} accessibilityLiveRegion="polite">
              <Text color="danger">{online.message}</Text>
              <Button label="Try again" kind="secondary" compact onPress={searchOnline} />
            </View>
          ) : online.results.length ? (
            <View style={styles.list}>
              {online.results.map((f, i) => (
                <FoodListRow key={f.barcode ?? `${f.name}-${i}`} food={{ ...f, servingLabel: f.servingLabel }} onPress={() => pickOnline(f)} />
              ))}
            </View>
          ) : (
            <View style={styles.gap}>
              <Text color="muted">Nothing found for “{online.query}”.</Text>
              <Button label="Create it yourself" kind="secondary" compact onPress={() => go('/food/edit', { name: online.query })} />
            </View>
          )}
          <Text variant="caption" color="muted" style={styles.credit}>
            Food data from Open Food Facts, a free, open database (ODbL).
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 52 },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 17, minHeight: 48 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.md },
  heading: { marginTop: space.md, marginBottom: space.xs },
  list: { marginTop: space.xs },
  empty: { paddingVertical: space.md },
  onlineBlock: { marginTop: space.md },
  gap: { gap: space.sm },
  credit: { marginTop: space.md },
});
