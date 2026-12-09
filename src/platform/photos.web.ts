import { newPhotoId } from '../lib/ids';
import { idbClear, idbDelete, idbGet, idbPut } from './idb';
import type { PhotoApi } from './types';

// Exercise photos: resized in a canvas to a ~160px thumbnail and ~800px-wide detail image, WebP where the
// browser can encode it (Safari can't, so JPEG). Stored in their own IndexedDB store, never in SQLite.
interface StoredPhoto {
  thumb: Blob;
  detail: Blob;
}

const urls = new Map<string, string>();

/**
 * The browser's picker. `camera` opens the camera straight away on phones; `library` leaves `capture` off, so
 * phones offer the photo library (iPhone: Photo Library / Take Photo / Choose File).
 */
function pickFile(source: 'camera' | 'library'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (source === 'camera') input.setAttribute('capture', 'environment');
    // iOS Safari only reports the choice to an input that's in the page: a detached one can be dropped while the
    // photo picker is open, and then nothing happens. Kept off-screen, and removed once answered.
    input.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;';
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    let answered = false;
    const answer = (file: File | null) => {
      if (answered) return;
      answered = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => answer(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => answer(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Loads a picked file as an image. Waits for `load` (decode() can reject big phone photos in Safari). */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new PhotoError('That photo couldn’t be opened. Try another one, or a screenshot of it.'));
    img.src = url;
  });
}

/** A photo that couldn't be used, with a message to show. */
export class PhotoError extends Error {}

function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((webp) => {
      if (webp && webp.type === 'image/webp') return resolve(webp);
      canvas.toBlob((jpeg) => (jpeg ? resolve(jpeg) : reject(new PhotoError('That photo couldn’t be resized on this device. Try another one.'))), 'image/jpeg', 0.85);
    }, 'image/webp', 0.85);
  });
}

/** Detail: scale to max width. Thumb: centre-crop to a square. */
function draw(img: HTMLImageElement, mode: 'thumb' | 'detail'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  if (mode === 'thumb') {
    const size = 160;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    canvas.width = canvas.height = size;
    c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
  } else {
    const w = Math.min(800, img.naturalWidth);
    const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
    canvas.width = w;
    canvas.height = h;
    c.drawImage(img, 0, 0, w, h);
  }
  return canvas;
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const fromBase64 = (data: string, mime: string) => {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

export const photos: PhotoApi = {
  canCapture: true,
  async capture(source = 'camera') {
    const file = await pickFile(source);
    if (!file) return null;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      if (!img.naturalWidth || !img.naturalHeight) throw new PhotoError('That photo couldn’t be opened. Try another one.');
      const [thumb, detail] = await Promise.all([encode(draw(img, 'thumb')), encode(draw(img, 'detail'))]);
      const id = newPhotoId();
      await idbPut('photos', id, { thumb, detail } satisfies StoredPhoto).catch(() => {
        throw new PhotoError('The photo couldn’t be saved on this device. Check there’s free space and try again.');
      });
      return id;
    } finally {
      URL.revokeObjectURL(url); // after drawing: Safari may still read it until then
    }
  },
  async url(photoId, size) {
    const key = `${photoId}:${size}`;
    const cached = urls.get(key);
    if (cached) return cached;
    const p = await idbGet<StoredPhoto>('photos', photoId);
    if (!p) return null;
    const url = URL.createObjectURL(p[size]);
    urls.set(key, url);
    return url;
  },
  async remove(photoId) {
    for (const size of ['thumb', 'detail']) {
      const u = urls.get(`${photoId}:${size}`);
      if (u) URL.revokeObjectURL(u);
      urls.delete(`${photoId}:${size}`);
    }
    await idbDelete('photos', photoId);
  },
  async exportAll(ids) {
    const out: Awaited<ReturnType<PhotoApi['exportAll']>> = {};
    for (const id of ids) {
      const p = await idbGet<StoredPhoto>('photos', id);
      if (!p) continue;
      out[id] = {
        thumb: { mime: p.thumb.type, data: await toBase64(p.thumb) },
        detail: { mime: p.detail.type, data: await toBase64(p.detail) },
      };
    }
    return out;
  },
  async importAll(map) {
    for (const [id, p] of Object.entries(map)) {
      await idbPut('photos', id, { thumb: fromBase64(p.thumb.data, p.thumb.mime), detail: fromBase64(p.detail.data, p.detail.mime) } satisfies StoredPhoto);
    }
  },
  async clear() {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls.clear();
    await idbClear('photos');
  },
};
