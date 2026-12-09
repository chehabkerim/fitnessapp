import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { fonts, radius, space, useTheme } from '../theme';
import { Icon } from './Icon';

/**
 * A rounded search box: filled, no outline; focused, its own border turns the accent (the input inside opts out
 * of the page's square focus ring via data-bare, see app/+html.tsx).
 */
export function SearchField({ tone = 'surface', ...props }: Omit<TextInputProps, 'style'> & { accessibilityLabel: string; tone?: 'surface' | 'bg' }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, { backgroundColor: tone === 'bg' ? c.bg : c.surface, borderColor: focused ? c.accent : 'transparent' }]}>
      <Icon name="search" size={20} color={focused ? c.accent : c.muted} />
      <TextInput
        placeholderTextColor={c.muted}
        {...props}
        {...({ dataSet: { bare: 'true' } } as object)}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.input, { color: c.ink }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1.5, borderRadius: radius.button, paddingHorizontal: space.md, minHeight: 52 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 17, minHeight: 48 },
});
