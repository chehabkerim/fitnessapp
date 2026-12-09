import { MUSCLES } from '../../lib/domain';
import { REGION_VISIBILITY, type FigureView } from '../../lib/muscles';
import { FIGURE } from '../../theme/schemes';
import { ATLAS } from './atlas';

const VIEWS: FigureView[] = ['front', 'back'];

describe('muscle atlas', () => {
  it('draws every muscle key in at least one view', () => {
    const drawn = new Set(VIEWS.flatMap((v) => ATLAS[v].regions.flatMap((r) => r.muscles)));
    expect(MUSCLES.filter((m) => !drawn.has(m))).toEqual([]);
  });

  it('matches the view visibility used to pick a small tile view', () => {
    for (const v of VIEWS) {
      const drawn = new Set(ATLAS[v].regions.flatMap((r) => r.muscles));
      expect([...drawn].sort()).toEqual(Object.keys(REGION_VISIBILITY[v]).sort());
    }
  });

  it('uses only the figure tones, and only closed shapes are filled', () => {
    for (const v of VIEWS) {
      const paths = [...ATLAS[v].base, ...ATLAS[v].regions.flatMap((r) => r.paths)];
      for (const p of paths) {
        if (p.line) expect(p.tone).toBeUndefined();
        else expect(FIGURE.tones[p.tone!]).toBeDefined();
      }
      expect(ATLAS[v].base[0]!.tone).toBe(0); // the silhouette
    }
  });
});
