import { memo, useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';

import type { Muscle } from '../../lib/domain';
import { MUSCLE_LABELS } from '../../lib/domain';
import type { FigureView, FigureZone } from '../../lib/muscles';
import { mix } from '../../lib/theme';
import { FIGURE, useTheme } from '../../theme';
import { ATLAS, ATLAS_VIEWBOX, type AtlasPath } from './atlas';

// Small tiles show a square crop: shoulders to hips with the forearms, or hips to calves.
const CROPS: Record<FigureZone, { x: number; y: number; size: number }> = {
  upper: { x: -16, y: 46, size: 212 },
  lower: { x: -10, y: 236, size: 200 },
};
// A highlighted muscle keeps the drawing's shading: each tone step darker in the atlas is this much darker.
const SHADE_STEP = 0.12;

export interface MuscleMapProps {
  view: FigureView;
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
  size: 'small' | 'large';
  /** Tile side for small; figure height for large. */
  px: number;
  /** Small only: which part of the figure the tile shows. */
  zone?: FigureZone;
}

type Shape = AtlasPath & { fill: string };

function MuscleMapImpl({ view, primary, secondary, size, px, zone = 'upper' }: MuscleMapProps) {
  const { c } = useTheme();
  const large = size === 'large';

  const shapes = useMemo(() => {
    const atlas = ATLAS[view];
    const tone = (p: AtlasPath) => (p.line ? 'none' : FIGURE.tones[p.tone ?? 0]!);
    const out: Shape[] = atlas.base.map((p) => ({ ...p, fill: tone(p) }));
    for (const r of atlas.regions) {
      const highlight = r.muscles.some((m) => primary.includes(m)) ? c.figurePrimary : r.muscles.some((m) => secondary.includes(m)) ? c.figureSecondary : null;
      const top = Math.max(...r.paths.map((p) => p.tone ?? 0));
      for (const p of r.paths) {
        out.push({ ...p, fill: highlight && !p.line ? mix(highlight, FIGURE.line, (top - (p.tone ?? 0)) * SHADE_STEP) : tone(p) });
      }
    }
    return out;
  }, [view, primary, secondary, c.figurePrimary, c.figureSecondary]);

  const crop = CROPS[zone];
  const vb = large ? `0 0 ${ATLAS_VIEWBOX.w} ${ATLAS_VIEWBOX.h}` : `${crop.x} ${crop.y} ${crop.size} ${crop.size}`;
  const width = large ? (px * ATLAS_VIEWBOX.w) / ATLAS_VIEWBOX.h : px;

  const label = `${view === 'front' ? 'Front' : 'Back'} view. Primary: ${primary.map((m) => MUSCLE_LABELS[m]).join(', ') || 'none'}${
    secondary.length ? `. Secondary: ${secondary.map((m) => MUSCLE_LABELS[m]).join(', ')}` : ''
  }.`;

  return (
    <Svg width={width} height={px} viewBox={vb} accessibilityRole="image" accessibilityLabel={label}>
      {shapes.map((s, i) => (
        <Path key={i} d={s.d} fill={s.fill} stroke={FIGURE.line} strokeWidth={s.w} strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </Svg>
  );
}

export const MuscleMap = memo(MuscleMapImpl);
