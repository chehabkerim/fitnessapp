import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Icon, Screen, SearchField, SegmentedControl, Text, type IconName } from '@/components';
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
      const message = e instanceof FoodApiError ? e.message : 'Open Food Facts didn’t answer. Try again in a moment.';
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
      <SearchField
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          if (online.state !== 'idle' && online.query !== t.trim()) setOnline({ state: 'idle' });
        }}
        onSubmitEditing={searchOnline}
        returnKeyType="search"
        placeholder="Search foods"
        accessibilityLabel="Search foods"
        autoFocus
      />

      <View style={styles.actions}>
        <ActionTile icon="camera" label="Scan barcode" short="Scan" onPress={() => go('/food/scan')} />
        <ActionTile icon="bolt" label="Quick add" onPress={() => go('/food/quick')} />
        <ActionTile icon="plus" label="New food" onPress={() => go('/food/edit')} />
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
      {local.length ? (
        <Card padded={false} style={styles.list}>
          {local.map((f, i) => (
            <FoodListRow key={f.id} first={i === 0} food={f} onPress={() => open(f)} />
          ))}
        </Card>
      ) : (
        <Text color="muted" style={styles.empty}>
          {emptyText}
        </Text>
      )}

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
            <Card padded={false} style={styles.list}>
              {online.results.map((f, i) => (
                <FoodListRow key={f.barcode ?? `${f.name}-${i}`} first={i === 0} food={{ ...f, servingLabel: f.servingLabel }} onPress={() => pickOnline(f)} />
              ))}
            </Card>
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

/** One of the three ways to add something that isn't in your lists: an even tile with an accent icon. */
function ActionTile({ icon, label, short, onPress }: { icon: IconName; label: string; short?: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(s) => [styles.tile, { backgroundColor: s.pressed || (s as { hovered?: boolean }).hovered ? c.raised : c.surface }]}
    >
      <Icon name={icon} size={24} color={c.accent} />
      <Text style={[styles.tileLabel, { color: c.ink }]} numberOfLines={1}>
        {short ?? label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.sm, marginVertical: space.md },
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: 84, borderRadius: radius.card, paddingHorizontal: space.xs },
  tileLabel: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  heading: { marginTop: space.md, marginBottom: space.xs },
  list: { marginTop: space.sm, overflow: 'hidden' },
  empty: { paddingVertical: space.md },
  onlineBlock: { marginTop: space.md },
  gap: { gap: space.sm },
  credit: { marginTop: space.md },
});
