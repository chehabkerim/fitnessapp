// Settings → Backup (Google Drive) and the reminder card on Train.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, Text } from '@/components';
import { useLive } from '@/db';
import { useNow } from '@/hooks/useNow';
import { useScreenFocused } from '@/hooks/useScreenFocused';
import { formatBackupTime, shouldRemind } from '@/lib/backup';
import type { BackupInfo } from '@/platform/drive';
import { space } from '@/theme';

import { backupNow, checkAutoBackup, currentFingerprint, deleteBackup, restoreFromDrive, signIn, signOut, turnOnAutoBackup, useBackupStatus } from './service';

const lastBackupText = (at: number | null, now: number) => (at ? `Last backup ${formatBackupTime(at, now)}.` : 'Not backed up yet.');

export function BackupCard() {
  const s = useBackupStatus();
  const [found, setFound] = useState<BackupInfo | null>(null);
  const [confirm, setConfirm] = useState<'restore' | 'delete' | 'signout' | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const now = useNow(60_000, true);
  const focused = useScreenFocused();

  // Load Google's script early, so tapping "Sign in" can open its window straight away, and check (each time
  // Settings is shown) whether automatic backups can be turned on here.
  useEffect(() => {
    if (s.available && focused) void checkAutoBackup();
  }, [s.available, focused]);

  if (!s.available) {
    return (
      <Card>
        <Text color="muted">Google Drive backup comes to the mobile app with its native release. Until then, use Backup, install and reset to save a file.</Text>
      </Card>
    );
  }

  const status = (text: string) => setDone(text);
  // Shown after signing in when Drive already has a backup (rendered in both states: signing in switches them).
  const foundSheet = (
    <ActionSheet
      visible={!!found}
      onClose={() => setFound(null)}
      title="Backup found"
      message={found ? `Your Google Drive has a backup from ${formatBackupTime(Date.parse(found.modifiedTime), now)}. Restoring replaces everything on this device with it.` : undefined}
      actions={[
        { label: 'Restore backup', onPress: async () => (await restoreFromDrive()) && status('Restored from Google Drive.') },
        { label: 'Not now', onPress: () => undefined },
      ]}
    />
  );

  if (!s.email) {
    return (
      <Card style={styles.card}>
        <Text>Back up your log to your own Google Drive and restore it on a new phone or browser.</Text>
        <Text variant="caption" color="muted">
          Plus Ultra only uses a private app folder in your Drive that it alone can see. It never sees your other files, and nothing is sent anywhere else.
        </Text>
        <Button
          label="Sign in with Google"
          loading={s.busy === 'signin'}
          onPress={async () => {
            setDone(null);
            const existing = await signIn();
            if (existing) setFound(existing);
          }}
        />
        {s.error ? (
          <Text color="danger" accessibilityLiveRegion="polite">
            {s.error}
          </Text>
        ) : null}
        {foundSheet}
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <Text variant="label">Signed in as {s.email}</Text>
      <Text color="muted" accessibilityLiveRegion="polite">
        {s.busy === 'backup' ? 'Backing up…' : s.busy === 'restore' ? 'Restoring…' : lastBackupText(s.lastBackupAt, now)}
        {s.waiting && !s.busy && !s.auto ? ' New changes are waiting: tap Back up now.' : ''}
      </Text>
      {s.auto ? (
        <Text variant="caption" color="muted">
          Automatic backups are on: whenever the app is open, changes are backed up about 20 seconds later.
        </Text>
      ) : s.autoAvailable ? (
        <>
          <Text variant="caption" color="muted">
            Turn on automatic backups so changes are backed up whenever the app is open, without tapping. Google asks you to confirm once.
          </Text>
          <Button label="Turn on automatic backups" kind="secondary" loading={s.busy === 'signin'} disabled={!!s.busy && s.busy !== 'signin'} onPress={async () => (await turnOnAutoBackup()) && status('Automatic backups are on.')} />
        </>
      ) : (
        <Text variant="caption" color="muted">
          Backs up automatically for an hour after you sign in or tap Back up now; after that, one tap brings it up to date.
          {s.autoAvailable === false ? ` Automatic backups aren’t available on this site yet (${s.autoStatus ?? 'unknown'}).` : ''}
        </Text>
      )}
      {s.error ? (
        <Text color="danger" accessibilityLiveRegion="polite">
          {s.error}
        </Text>
      ) : done ? (
        <Text color="accentText" accessibilityLiveRegion="polite">
          {done}
        </Text>
      ) : null}
      <View style={styles.row}>
        <Button label="Back up now" loading={s.busy === 'backup'} disabled={!!s.busy && s.busy !== 'backup'} onPress={async () => (await backupNow({ interactive: true })) && status('Backed up to Google Drive.')} style={styles.flex} />
        <Button label="Restore" kind="secondary" disabled={!!s.busy} onPress={() => setConfirm('restore')} style={styles.flex} />
      </View>
      <View style={styles.row}>
        <Button label="Delete backup" kind="link" disabled={!!s.busy || !s.fileId} onPress={() => setConfirm('delete')} />
        <Button label="Sign out" kind="link" disabled={!!s.busy} onPress={() => setConfirm('signout')} />
      </View>
      <ActionSheet
        visible={confirm === 'restore'}
        onClose={() => setConfirm(null)}
        title="Restore from Google Drive?"
        message="Everything on this device is replaced with your backup."
        actions={[{ label: 'Restore backup', destructive: true, onPress: async () => (await restoreFromDrive()) && status('Restored from Google Drive.') }]}
      />
      <ActionSheet
        visible={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title="Delete your backup?"
        message="The backup is removed from your Google Drive. Your data on this device stays."
        actions={[{ label: 'Delete backup', destructive: true, onPress: async () => (await deleteBackup()) && status('Backup deleted from Google Drive.') }]}
      />
      <ActionSheet
        visible={confirm === 'signout'}
        onClose={() => setConfirm(null)}
        title="Sign out of Google?"
        message="Backups stop on this device. Your backup stays in Google Drive and your data stays here."
        actions={[{ label: 'Sign out', onPress: () => void signOut().then(() => setDone(null)) }]}
      />
      {foundSheet}
    </Card>
  );
}

/** On Train: a nudge when signed in, with changes not backed up for over a day. */
export function BackupReminder() {
  const s = useBackupStatus();
  const now = useNow(60_000, true);
  const changed = useLive(() => (s.email && s.available ? currentFingerprint() !== s.fingerprint : false), [s.email, s.fingerprint, s.available]);
  if (!shouldRemind({ signedIn: !!s.email, lastBackupAt: s.lastBackupAt, changed, now })) return null;
  return (
    <Card style={styles.reminder}>
      <Text variant="subheading">Back up to Google Drive</Text>
      <Text color="muted">{s.lastBackupAt ? `Your last backup was ${formatBackupTime(s.lastBackupAt, now)}.` : 'You haven’t backed up yet.'}</Text>
      {s.error ? <Text color="danger">{s.error}</Text> : null}
      <Button label="Back up now" kind="secondary" compact loading={s.busy === 'backup'} onPress={() => void backupNow({ interactive: true })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm, justifyContent: 'space-between', alignItems: 'center' },
  reminder: { gap: space.xs, marginBottom: space.sm, alignItems: 'flex-start' },
});
