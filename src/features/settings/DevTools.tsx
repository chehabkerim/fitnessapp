// Hidden developer tools: tap the version line in Settings → About five times to show them.
// Holds the one-time gym log import (lib/progress/gymlog); safe to run again, it skips sessions already imported.
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, SectionTitle, Text } from '@/components';
import { flushNow, useRepos } from '@/db';
import { files } from '@/platform/files';
import { space } from '@/theme';

const TAPS = 5;
const WINDOW_MS = 3000;

/** Counts quick taps on its child; calls onUnlock after five within three seconds. */
export function SecretTap({ onUnlock, children }: { onUnlock: () => void; children: React.ReactNode }) {
  const taps = useRef<number[]>([]);
  return (
    <Pressable
      // Not announced as a control: it's a hidden developer shortcut, the text reads as plain text.
      accessible={false}
      tabIndex={-1}
      style={styles.secret}
      onPress={() => {
        const now = Date.now();
        taps.current = [...taps.current.filter((t) => now - t < WINDOW_MS), now];
        if (taps.current.length >= TAPS) {
          taps.current = [];
          onUnlock();
        }
      }}
    >
      {children}
    </Pressable>
  );
}

export function DevTools() {
  const repos = useRepos();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string; added?: number } | null>(null);

  const importLog = async () => {
    setStatus(null);
    try {
      const data = await files.openJson();
      if (data == null) return;
      setBusy(true);
      const r = repos.progress.importGymLog(data);
      await flushNow();
      const parts = [
        r.added ? `Imported ${r.added.toLocaleString('en-GB')} sessions (${r.sets.toLocaleString('en-GB')} sets).` : 'Nothing new to import.',
        r.skipped ? `${r.skipped} already imported, skipped.` : '',
        r.exercisesCreated ? `${r.exercisesCreated} exercises added to your library.` : '',
        r.skippedVariants ? `${r.skippedVariants} entries without a weight left out.` : '',
        r.unmapped.length ? `Kept as their own exercises: ${r.unmapped.join(', ')}.` : '',
      ];
      setStatus({ tone: 'ok', text: parts.filter(Boolean).join(' '), added: r.added });
    } catch (e) {
      setStatus({ tone: 'error', text: `Import failed: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <SectionTitle>Developer</SectionTitle>
      <Card>
        <Text color="muted" style={styles.body}>
          One-time import of a gym log (JSON). Each session becomes a finished workout; running it again skips sessions already imported.
        </Text>
        <Button label="Import gym log (JSON)" kind="secondary" onPress={importLog} loading={busy} />
        {status ? (
          <Text color={status.tone === 'error' ? 'danger' : 'muted'} style={styles.status} accessibilityLiveRegion="polite">
            {status.text}
          </Text>
        ) : null}
        {status?.added ? <Button label="Open Progress" kind="ghost" onPress={() => router.push('/progress')} /> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  secret: { alignSelf: 'stretch' },
  body: { marginBottom: space.md },
  status: { marginTop: space.md },
});
