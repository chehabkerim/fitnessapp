# Muscle atlas

The app's muscle figure, drawn by the owner in the "Plus Ultra" Figma file (frame "Muscle atlas": Front view, Back view).

- `front.svg`, `back.svg`: the two views exported from Figma as SVG with layer names as ids. The Figma frame shows an example highlight (a wide-grip seated row); those fills are swapped back to the neutral greys here.
- `node scripts/gen-atlas.mjs` turns them into `src/components/MuscleMap/atlas.ts`. Re-export and re-run it after changing the drawing in Figma. It fails on an unknown layer name, fill or stroke so nothing changes silently: new muscles need a line in its `MUSCLE` table.
- Colours: the six greys and the line colour are `FIGURE` in `src/theme/schemes.ts`. Highlights come from the active colour scheme.
