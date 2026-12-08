// Copies the WASM files the web app needs into public/, so it loads them from our own origin (no CDN) and the
// service worker can precache them: sql.js (the database) and zxing (the barcode decoder used on browsers
// without a built-in BarcodeDetector, e.g. iPhone Safari).
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const files = [
  ['node_modules/sql.js/dist/sql-wasm-browser.wasm', 'public/sql-wasm.wasm'],
  ['node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing_reader.wasm'],
];
for (const [from, to] of files) {
  copyFileSync(join(root, from), join(root, to));
  console.log(to);
}
