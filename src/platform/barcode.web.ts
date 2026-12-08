// expo-camera reads barcodes with the browser's BarcodeDetector where there is one (Chrome on Android) and
// otherwise with the barcode-detector polyfill (zxing WASM). Point the polyfill at our own copy of the WASM
// (public/zxing_reader.wasm, precached by the service worker) instead of its default CDN, so scanning works
// offline and makes no third-party requests.
import { setZXingModuleOverrides } from 'barcode-detector';

let prepared = false;

export function prepareBarcodeScanner() {
  if (prepared) return;
  prepared = true;
  setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${window.location.origin}/zxing_reader.wasm` : prefix + path),
  });
}
