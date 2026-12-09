import { StyleSheet, View, type ViewProps } from 'react-native';

import { radius, space, useTheme } from '../theme';

/** A filled surface with no outline (calmer than bordered cards). `accent` adds an accent border (records card, today). */
export function Card({ style, padded = true, accent, ...rest }: ViewProps & { padded?: boolean; accent?: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: accent ? c.accent : 'transparent', borderWidth: 1.5 }, padded && styles.padded, style]}
      {...rest}
    />
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.line, marginLeft: inset }} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card },
  padded: { padding: space.md },
});
