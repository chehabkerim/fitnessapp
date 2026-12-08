/**
 * @jest-environment node
 */
// Every colour scheme has its own app icon set and web manifest (scripts/make-icons.mjs), in its colours.
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import { COLOR_SCHEMES } from '../lib/domain';
import { SCHEMES } from './schemes';

const root = join(__dirname, '..', '..');
const icons = JSON.parse(readFileSync(join(root, 'design/plus-ultra/scheme-icons.json'), 'utf8')) as Record<string, { background: string; u: string; ltra: string }>;

describe.each(COLOR_SCHEMES)('%s icon', (scheme) => {
  const dir = scheme === 'neon' ? 'icons' : `icons/${scheme}`;

  it('uses the scheme colours ("LTRA" in the accent, "U" in the button colour where it has its own)', () => {
    const base = SCHEMES[scheme].base;
    expect(icons[scheme]).toBeDefined();
    expect(icons[scheme]!.ltra.toUpperCase()).toBe(base.accent.toUpperCase());
    if (base.primary) expect(icons[scheme]!.u.toUpperCase()).toBe(base.primary.toUpperCase());
  });

  it('has its icon files and a manifest pointing at them', () => {
    for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) expect(existsSync(join(root, 'public', dir, f))).toBe(true);
    const manifest = JSON.parse(readFileSync(join(root, 'public/manifests', `${scheme}.webmanifest`), 'utf8'));
    expect(manifest.id).toBe('/workouts'); // the same app whichever icon it was installed with
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([`/${dir}/icon-192.png`, `/${dir}/icon-512.png`, `/${dir}/maskable-512.png`]);
  });
});
