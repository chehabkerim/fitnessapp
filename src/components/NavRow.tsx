import { Pressable, StyleSheet, View } from 'react-native';

import { fonts, space, useTheme } from '../theme';
import { Divider } from './Card';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** A tappable list row: accent icon, uppercase label, optional value, chevron. Put several in a Card (padded={false}). */
export function NavRow({ icon, label, value, onPress, first }: { icon: IconName; label: string; value?: string; onPress: () => void; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View>
      {first ? null : <Divider inset={space.md + 22 + space.sm} />}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}, ${value}` : label}
        style={(s) => [styles.row, { backgroundColor: (s as { hovered?: boolean }).hovered ? c.raised : 'transparent', opacity: s.pressed ? 0.7 : 1 }]}
      >
        <Icon name={icon} size={22} color={c.accent} />
        <Text style={[styles.label, { color: c.ink }]} numberOfLines={1}>
          {label}
        </Text>
        {value ? (
          <Text style={[styles.value, { color: c.listText }]} numeric numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        <Icon name="forward" size={18} color={c.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingHorizontal: space.md },
  label: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, letterSpacing: 1.2, textTransform: 'uppercase' },
  value: { fontFamily: fonts.cond700, fontSize: 18 },
});
