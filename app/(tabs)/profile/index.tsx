import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Icon, IconButton, NavRow, Screen, Sheet, Text, usePhotoUrl } from '@/components';
import { useLive, useRepos } from '@/db';
import { BadgeEmblem } from '@/features/badges/BadgeEmblem';
import { useBackupStatus } from '@/features/backup/service';
import { BADGE_BY_ID, BADGE_COUNT, nextBadge } from '@/lib/badges';
import { cleanName, initials, profileSummary, sinceLabel } from '@/lib/profile';
import { WEEKDAYS } from '@/lib/schedule';
import { photos } from '@/platform/photos';
import { fonts, radius, space, useTheme } from '@/theme';

/** Profile (a tab): you, your numbers, and the way into Settings (the gear). */
export default function Profile() {
  const router = useRouter();
  const { c } = useTheme();
  const settings = useLive((r) => r.settings.get());
  const summary = useLive((r) => profileSummary(r.workouts.history().map((h) => ({ date: h.workout.date, prs: h.prs }))));
  const badge = useLive((r) => {
    const o = r.badges.overview();
    const latest = [...o.earned.values()].sort((a, b) => b.earnedAt - a.earnedAt)[0];
    const status = latest ? o.statuses.find((s) => s.badge.id === latest.badgeId) : nextBadge(o.statuses);
    return { count: o.earned.size, id: status?.badge.id ?? null, earned: status?.earned ?? false, value: status?.value ?? 0 };
  });
  const trainingDays = useLive((r) => {
    const week = r.schedule.week();
    return WEEKDAYS.filter((d) => week[d].length > 0).length;
  });
  const backup = useBackupStatus();
  const [editing, setEditing] = useState(false);
  const def = badge.id ? BADGE_BY_ID.get(badge.id) : undefined;
  const name = settings.profileName;

  const backupValue = !backup.available ? 'Export' : !backup.email ? 'Off' : backup.auto ? 'Automatic' : 'On';

  return (
    <Screen title="Profile" inTabs right={<IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />}>
      <View style={styles.hero}>
        <Avatar name={name} photoId={settings.profilePhotoId} size={104} onPress={() => setEditing(true)} />
        <View style={styles.nameRow}>
          <View style={styles.flex}>
            {name ? (
              <Text style={[styles.name, { color: c.ink }]} numberOfLines={2} accessibilityRole="header">
                {name}
              </Text>
            ) : (
              <Pressable onPress={() => setEditing(true)} accessibilityRole="button" accessibilityLabel="Add your name">
                <Text style={[styles.name, { color: c.accentText }]}>Add your name</Text>
              </Pressable>
            )}
            <Text color="muted">{sinceLabel(summary.since)}</Text>
          </View>
          <Button label="Edit" icon="edit" kind="secondary" compact a11yLabel="Edit profile" onPress={() => setEditing(true)} />
        </View>
      </View>

      <View style={styles.tiles}>
        <Pressable
          onPress={() => router.push('/badges')}
          accessibilityRole="button"
          accessibilityLabel={`Badges: ${badge.count} of ${BADGE_COUNT} earned`}
          style={(s) => [styles.tile, { backgroundColor: c.surface, opacity: s.pressed ? 0.8 : 1 }]}
        >
          <View style={styles.tileTop}>
            <Text variant="overline" color="muted">
              Badges
            </Text>
            <Icon name="forward" size={18} color={c.muted} />
          </View>
          <View style={styles.emblem}>{def ? <BadgeEmblem badge={def} earned={badge.earned} value={badge.value} units={settings.units} size={84} /> : null}</View>
          <Text style={[styles.tileValue, { color: c.ink }]} numeric>
            {badge.count}
            <Text style={[styles.tileOf, { color: c.muted }]}> / {BADGE_COUNT}</Text>
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/history')}
          accessibilityRole="button"
          accessibilityLabel={`Days trained: ${summary.daysTrained}. ${summary.workouts} workouts`}
          style={(s) => [styles.tile, { backgroundColor: c.surface, opacity: s.pressed ? 0.8 : 1 }]}
        >
          <View style={styles.tileTop}>
            <Text variant="overline" color="muted">
              Days trained
            </Text>
            <Icon name="forward" size={18} color={c.muted} />
          </View>
          <View style={styles.emblem}>
            <Text style={[styles.bigNumber, { color: c.ink }]} numeric adjustsFontSizeToFit numberOfLines={1}>
              {summary.daysTrained.toLocaleString('en-GB')}
            </Text>
          </View>
          <Text style={[styles.tileValue, { color: c.ink }]} numeric>
            {summary.workouts.toLocaleString('en-GB')}
            <Text style={[styles.tileOf, { color: c.muted }]}> workouts</Text>
          </Text>
        </Pressable>
      </View>

      <Card padded={false} style={styles.rows}>
        <NavRow first icon="bolt" label="Personal records" value={summary.prs.toLocaleString('en-GB')} onPress={() => router.push('/progress')} />
        <NavRow icon="calendar" label="Weekly schedule" value={trainingDays ? `${trainingDays} day${trainingDays === 1 ? '' : 's'}` : 'Not set'} onPress={() => router.push('/schedule')} />
        <NavRow icon="list" label="Exercise library" onPress={() => router.push('/exercises')} />
        <NavRow icon="cloud" label="Google Drive backup" value={backupValue} onPress={() => router.push('/settings')} />
      </Card>

      <EditProfile visible={editing} onClose={() => setEditing(false)} name={name} photoId={settings.profilePhotoId} />
    </Screen>
  );
}

/** Your photo, else your initials, else a person icon; ringed in the accent. */
function Avatar({ name, photoId, size, onPress }: { name: string | null; photoId: string | null; size: number; onPress?: () => void }) {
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
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={photoId ? 'Your photo. Edit profile' : 'Add a photo. Edit profile'} style={ring}>
      {face}
    </Pressable>
  );
}

function EditProfile({ visible, onClose, name, photoId }: { visible: boolean; onClose: () => void; name: string | null; photoId: string | null }) {
  const repos = useRepos();
  const { c } = useTheme();
  const [draft, setDraft] = useState(name ?? '');
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [seen, setSeen] = useState(visible);
  if (visible !== seen) {
    setSeen(visible);
    if (visible) {
      setDraft(name ?? '');
      setPhotoError(null);
    }
  }

  // Busy only once a photo is being processed would be nicer, but the picker can't say when it opens; so the
  // buttons never lock (a picker closed without a choice must not leave them disabled).
  const choosePhoto = async (source: 'library' | 'camera') => {
    setPhotoError(null);
    try {
      const id = await photos.capture(source);
      if (!id) return;
      setBusy(true);
      if (photoId) await photos.remove(photoId);
      repos.settings.update({ profilePhotoId: id });
    } catch (e) {
      setPhotoError(e instanceof Error && e.message ? e.message : 'That photo couldn’t be used. Try another one.');
    } finally {
      setBusy(false);
    }
  };
  const removePhoto = async () => {
    if (!photoId) return;
    repos.settings.update({ profilePhotoId: null });
    await photos.remove(photoId);
  };
  const save = () => {
    repos.settings.update({ profileName: cleanName(draft) });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Edit profile">
      <View style={styles.editPhoto}>
        <Avatar name={cleanName(draft)} photoId={photoId} size={88} />
        {photos.canCapture ? (
          <View style={[styles.flex, styles.photoButtons]}>
            <Button label="Choose from library" icon="profile" kind="secondary" compact loading={busy} onPress={() => void choosePhoto('library')} />
            <Button label="Take a photo" icon="camera" kind="secondary" compact onPress={() => void choosePhoto('camera')} />
            {photoId ? <Button label="Remove photo" kind="ghost" compact onPress={() => void removePhoto()} /> : null}
          </View>
        ) : (
          <Text color="muted" style={styles.flex}>
            Photos come to the mobile app with its native release.
          </Text>
        )}
      </View>
      {photoError ? (
        <Text color="danger" accessibilityLiveRegion="polite" style={styles.photoError}>
          {photoError}
        </Text>
      ) : null}
      <Text variant="label" color="muted" style={styles.inputLabel}>
        Name
      </Text>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="Your name"
        placeholderTextColor={c.muted}
        accessibilityLabel="Name"
        maxLength={40}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={save}
        style={[styles.input, { color: c.ink, backgroundColor: c.raised, borderColor: c.outline }]}
      />
      <Text variant="caption" color="muted" style={styles.hint}>
        Your name and photo stay on this device and in your backups. They’re never shared.
      </Text>
      <Button label="Save" onPress={save} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.md, marginBottom: space.lg },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { fontFamily: fonts.bodySemi, fontSize: 28, lineHeight: 34 },
  tiles: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm },
  tile: { flex: 1, borderRadius: radius.card, padding: space.md, gap: space.xs, minHeight: 196 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  emblem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 96 },
  bigNumber: { fontFamily: fonts.cond800i, fontSize: 64, lineHeight: 68 },
  tileValue: { fontFamily: fonts.cond800, fontSize: 22, lineHeight: 26, textAlign: 'center' },
  tileOf: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  rows: { overflow: 'hidden' },
  ring: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  editPhoto: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  photoButtons: { gap: space.xs, alignItems: 'flex-start' },
  photoError: { marginBottom: space.sm },
  inputLabel: { marginBottom: space.xxs },
  input: { fontFamily: fonts.body, fontSize: 17, minHeight: 52, borderRadius: radius.row, borderWidth: 1, paddingHorizontal: space.md },
  hint: { marginTop: space.xs, marginBottom: space.md },
});
