import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, usePhotoUrl } from '@/components';
import { initials } from '@/lib/profile';
import { fonts, useTheme } from '@/theme';

/** Your photo, else your initials, else a person icon; ringed in the accent. */
export function Avatar({ name, photoId, size, onPress, label }: { name: string | null; photoId: string | null; size: number; onPress?: () => void; label?: string }) {
  const { c } = useTheme();
  const url = usePhotoUrl(photoId, 'detail');
  const letters = initials(name);
  const inner = size - 8;
  const face = (
    <View style={[styles.avatar, { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: c.raised }]}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: inner, height: inner }} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : letters ? (
        <Text style={{ fontFamily: fonts.cond800i, fontSize: inner * 0.38, color: c.ink }}>{letters}</Text>
      ) : (
        <Icon name="profile" size={inner * 0.45} color={c.muted} />
      )}
    </View>
  );
  const ring = [styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: c.accent }];
  if (!onPress)
    return (
      <View style={ring} accessible accessibilityRole="image" accessibilityLabel={url ? 'Your photo' : 'No photo yet'}>
        {face}
      </View>
    );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? (photoId ? 'Your photo. Edit profile' : 'Add a photo. Edit profile')} style={ring}>
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
