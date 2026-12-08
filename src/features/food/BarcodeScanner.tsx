// Barcode scanner: the camera (expo-camera; on the web it uses the browser's BarcodeDetector or our local zxing
// WASM) plus a typed-barcode fallback that always works (desktop, camera denied or missing).
import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Text } from '@/components';
import { normaliseBarcode } from '@/lib/nutrition';
import { prepareBarcodeScanner } from '@/platform/barcode';
import { haptics } from '@/platform/haptics';
import { fonts, radius, space, useTheme } from '@/theme';

const TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

export function BarcodeScanner({ onCode, paused }: { onCode: (code: string) => void; paused?: boolean }) {
  const { c } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mountError, setMountError] = useState(false);
  const [typed, setTyped] = useState('');
  const handled = useRef<string | null>(null);

  useEffect(() => {
    prepareBarcodeScanner();
    CameraView.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);
  // Scan again once the parent un-pauses (e.g. after "Scan another").
  useEffect(() => {
    if (!paused) handled.current = null;
  }, [paused]);

  const found = (raw: string) => {
    const code = normaliseBarcode(raw);
    if (!code || handled.current === code || paused) return;
    handled.current = code;
    haptics.success();
    onCode(code);
  };
  const typedCode = normaliseBarcode(typed);

  const camera = (() => {
    if (available === false || mountError) {
      return <Notice title="No camera available" body="Type the barcode below instead (the digits under the stripes)." />;
    }
    if (!permission || available == null) return <Notice title="Starting the camera…" />;
    if (!permission.granted) {
      return permission.canAskAgain ? (
        <Notice title="Scan a barcode" body="Plus Ultra uses the camera only to read food barcodes. Nothing is recorded or sent anywhere.">
          <Button label="Allow camera" onPress={() => void requestPermission()} />
        </Notice>
      ) : (
        <Notice title="Camera access is off" body="Turn it on for Plus Ultra in your browser or phone settings, or type the barcode below." />
      );
    }
    return (
      <View style={[styles.cameraBox, { borderColor: c.line }]}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: TYPES }}
          onBarcodeScanned={paused ? undefined : (r) => found(r.data)}
          onMountError={() => setMountError(true)}
          accessibilityLabel="Camera viewfinder. Point it at a barcode."
        />
        <View pointerEvents="none" style={[styles.frame, { borderColor: c.accent }]} />
      </View>
    );
  })();

  return (
    <View style={styles.wrap}>
      {camera}
      {permission?.granted && available && !mountError ? (
        <Text variant="caption" color="muted">
          Hold the barcode flat, about 15 cm away, in good light, with the stripes across the frame. Too close and the camera can’t focus.
        </Text>
      ) : null}
      <Text variant="overline" color="muted" style={styles.or}>
        Or type it
      </Text>
      <View style={styles.typeRow}>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder="Barcode number"
          placeholderTextColor={c.muted}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityLabel="Barcode number"
          onSubmitEditing={() => typedCode && found(typedCode)}
          returnKeyType="search"
          style={[styles.input, { color: c.ink, backgroundColor: c.raised, borderColor: c.line }]}
        />
        <Button label="Look up" kind="secondary" disabled={!typedCode} onPress={() => typedCode && found(typedCode)} />
      </View>
    </View>
  );
}

function Notice({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityLiveRegion="polite">
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {body ? (
        <Text color="muted" align="center">
          {body}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  cameraBox: { height: 280, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '72%', height: 120, borderWidth: 2, borderRadius: radius.md },
  notice: { minHeight: 200, borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.sm, alignItems: 'center', justifyContent: 'center' },
  or: { marginTop: space.sm },
  typeRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  input: { flex: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md, fontFamily: fonts.bodyMedium, fontSize: 18 },
});
