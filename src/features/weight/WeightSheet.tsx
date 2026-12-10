// Log or edit a weigh-in. Touch devices get an in-sheet number pad (no system keyboard); desktop types.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Icon, SegmentedControl, Sheet, Text } from '@/components';
import { useLive, useRepos } from '@/db';
import { usePointerFine } from '@/hooks/usePointerFine';
import { addDays, toLocalDate } from '@/lib/dates';
import type { Units } from '@/lib/domain';
import { formatDayMonth } from '@/lib/format';
import { applyKey } from '@/lib/keypad';
import { fromKg, unitLabel } from '@/lib/units';
import { BODY_WEIGHT_KG, bodyWeightValue, formatBodyWeight, parseBodyWeight, type WeightEntry } from '@/lib/weight';
import { haptics } from '@/platform/haptics';
import { fonts, layout, radius, space, useTheme } from '@/theme';

export interface WeightSheetProps {
  visible: boolean;
  onClose(): void;
  /** Edit this weigh-in (its day stays); otherwise log a new one for today or yesterday. */
  editing?: WeightEntry | null;
}

export function WeightSheet({ visible, onClose, editing }: WeightSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? 'Edit weight' : 'Log weight'}>
      {visible ? <WeightForm key={editing?.date ?? 'new'} editing={editing ?? null} onDone={onClose} /> : null}
    </Sheet>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;
const CHIPS = [-0.5, -0.1, 0.1, 0.5];
const shown = (kg: number | null | undefined, units: Units) => (kg == null ? '' : bodyWeightValue(kg, units).toFixed(1));

function WeightForm({ editing, onDone }: { editing: WeightEntry | null; onDone(): void }) {
  const { c } = useTheme();
  const repos = useRepos();
  const typing = usePointerFine();
  const units = useLive((r) => r.settings.get().units);
  const today = toLocalDate();
  const yesterday = addDays(today, -1);
  const entries = useLive((r) => r.weight.all());
  const latest = entries[entries.length - 1] ?? null;

  const [date, setDate] = useState(editing?.date ?? today);
  // Prefilled with the weigh-in being edited, else the last one: mornings rarely differ by more than a little.
  const [text, setText] = useState(() => shown(editing?.kg ?? latest?.kg, units));
  const [fresh, setFresh] = useState(true); // the first key replaces the value
  const [tried, setTried] = useState(false);
  const kg = parseBodyWeight(text, units);
  const existing = editing ? null : (entries.find((e) => e.date === date) ?? null);
  const unit = unitLabel(units);
  const range = `${Math.ceil(fromKg(BODY_WEIGHT_KG.min, units))}–${Math.floor(fromKg(BODY_WEIGHT_KG.max, units))} ${unit}`;

  const press = (key: (typeof KEYS)[number]) => {
    haptics.selection();
    setText((t) => applyKey(t, key, fresh, true));
    setFresh(false);
  };
  const nudge = (delta: number) => {
    const n = Math.max(0, (Number(text.replace(',', '.')) || 0) + delta);
    setText(n.toFixed(1));
    setFresh(false);
  };
  const save = () => {
    setTried(true);
    if (kg == null) return;
    if (editing) repos.weight.update(editing.date, { date: editing.date, kg });
    else repos.weight.log(date, kg);
    haptics.success();
    onDone();
  };
  const remove = () => {
    if (!editing) return;
    repos.weight.remove(editing.date);
    onDone();
  };

  return (
    <View style={styles.form}>
      {editing ? (
        <Text variant="overline" color="muted">
          {editing.date === today ? 'Today' : formatDayMonth(editing.date)}
        </Text>
      ) : (
        <SegmentedControl
          label="Day"
          value={date === yesterday ? 'yesterday' : 'today'}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
          onChange={(v) => setDate(v === 'yesterday' ? yesterday : today)}
        />
      )}

      <View style={[styles.display, { backgroundColor: c.raised, borderColor: tried && kg == null ? c.danger : c.line }]}>
        {typing ? (
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              setFresh(false);
            }}
            onSubmitEditing={save}
            autoFocus
            selectTextOnFocus
            inputMode="decimal"
            keyboardType="decimal-pad"
            placeholder="0.0"
            placeholderTextColor={c.muted}
            accessibilityLabel={`Weight in ${unit}`}
            style={[styles.number, styles.input, { color: c.ink }]}
          />
        ) : (
          <Text style={[styles.number, { color: text ? c.ink : c.muted }]} numeric accessibilityLabel={`Weight: ${text || 'empty'} ${unit}`} accessibilityLiveRegion="polite">
            {text || '0.0'}
          </Text>
        )}
        <Text variant="overline" color="muted">
          {unit}
        </Text>
      </View>

      <View style={styles.chips}>
        {CHIPS.map((d) => (
          <Pressable
            key={d}
            onPress={() => nudge(d)}
            accessibilityRole="button"
            accessibilityLabel={`${d > 0 ? 'Add' : 'Subtract'} ${Math.abs(d)} ${unit}`}
            style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? c.raised : c.bg, borderColor: c.outline }]}
          >
            <Text variant="value" numeric>
              {d > 0 ? '+' : '−'}
              {Math.abs(d)}
            </Text>
          </Pressable>
        ))}
      </View>

      {!typing ? (
        <View style={styles.pad}>
          {KEYS.map((k) => (
            <Pressable
              key={k}
              onPress={() => press(k)}
              accessibilityRole="button"
              accessibilityLabel={k === 'back' ? 'Delete digit' : k === '.' ? 'Decimal point' : k}
              style={({ pressed }) => [styles.key, { backgroundColor: pressed ? c.outline : c.raised }]}
            >
              {k === 'back' ? (
                <Icon name="backspace" size={26} color={c.ink} />
              ) : (
                <Text style={[styles.keyText, { color: c.ink }]}>{k}</Text>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}

      {tried && kg == null ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="assertive">
          Enter your weight in {unit} ({range}).
        </Text>
      ) : existing ? (
        <Text variant="caption" color="muted">
          You logged {formatBodyWeight(existing.kg, units)} {date === today ? 'today' : 'yesterday'}. Saving replaces it.
        </Text>
      ) : null}

      <Button label="Save weight" icon="check" onPress={save} />
      {editing ? <Button label="Delete weigh-in" kind="danger" icon="trash" onPress={remove} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  display: { borderRadius: radius.button, borderWidth: 1, alignItems: 'center', paddingVertical: space.md, gap: 2 },
  number: { fontFamily: fonts.cond800i, fontSize: 72, lineHeight: 78, fontVariant: ['tabular-nums'] },
  input: { textAlign: 'center', width: '100%', minWidth: 0, paddingVertical: 0, outlineWidth: 0 } as object,
  chips: { flexDirection: 'row', gap: space.sm },
  chip: { flex: 1, minHeight: layout.minTap, borderRadius: radius.row, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  key: { width: '30%', flexGrow: 1, height: 56, borderRadius: radius.row, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.cond700, fontSize: 28 },
});
