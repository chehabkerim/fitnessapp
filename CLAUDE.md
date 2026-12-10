# Plus Ultra — Fitness Tracker (iOS + Android)

## Product
"Plus Ultra" is a personal fitness tracker for workouts, calories/food and body weight, with a weekly training schedule and a calendar of the days you trained. **Steps are off the plan for now (the owner's choice):** no step tracking, step screens or step permissions. Apple Health (iOS) and Health Connect (Android) come with the native builds (Phase 5), only to optionally save finished workouts. Local-first, no backend for data: optional Google sign-in backs the log up to the user's own Google Drive (see "Google Drive backup"; one small Vercel function only renews Google's access); public release planned. **The app logs; it never plans:** no calorie targets, goals or diet advice. It should feel bold and fast: a dark, high-contrast training tool that is quick to use at the gym, not a gamified app.
- Name: "Plus Ultra" is used in app.config (name), the web manifest (`name` and `short_name`), the HTML `<title>`, the splash screen and Settings → About. Beyond the name, no My Hero Academia artwork, characters, logos or fonts. One exception the owner chose: the "BakuDeku" colour scheme (colours only). Rename it before any app-store release.
- "PLUS ULTRA" also names the personal-record moment: the PR banner (accent fill, onAccent text: bolt + "New personal record", "PLUS ULTRA" huge, record type and value), the PR badge on a set row, and the records card on the Workout complete screen. A strong haptic plays (vibrate on Android web). Beyond the name and these, the phrase appears nowhere else (badges: only the Plus Ultra category, stage 2).

## Tech stack
- Expo (latest stable SDK) + TypeScript (strict), Expo Router for navigation
- Web target via react-native-web with Expo Router static output (`web.output: "static"`). Web is the primary test target for Phase 1 (see "Web first" below); iOS and Android build from the same codebase.
- Phases 1–4 run in Expo Go on a phone (no custom native modules). From Phase 5, development builds via EAS Build (expo-dev-client) are required because of the native health modules.
- iOS health (Phase 5): @kingstinct/react-native-healthkit (with its Expo config plugin). v16 also needs react-native-nitro-modules as a peer dependency.
- Android health (Phase 5): react-native-health-connect v4, using its own config plugin. `expo-health-connect` is deprecated and was merged into it, so don't install it.
- Wrap both behind one shared interface in /src/health (e.g. requestPermissions(), getPermissionStatus(), saveWorkout(); the step readers in the current mock interface are unused while steps are off the plan) so the rest of the app never touches platform-specific code
- Local storage: Drizzle ORM over SQLite, behind a repository layer in /src/db. Native uses expo-sqlite; web uses sql.js with IndexedDB persistence (see "Web first → Storage").
- Charts: react-native-svg, with d3-scale + d3-shape for scales and paths (Progress). The d3 family got mass patch releases on 2026-11-03, so d3-scale 4.0.2 / d3-shape 3.2.0 are pinned exactly and their d3 dependencies pinned through `overrides` in package.json; review before bumping. victory-native (Skia) stays out: on web, Skia loads CanvasKit, a 7.2 MB wasm file (2.9 MB gzipped).
- Fonts: @expo-google-fonts/barlow-condensed and @expo-google-fonts/barlow
- Google sign-in (web): Google Identity Services, loaded from `https://accounts.google.com/gsi/client` only when the backup card is shown (Google requires its own script; it's the one third-party script). No npm package. Plus one Vercel function, `api/google-token.ts` (logic in `server/googleToken.ts`, Node's built-in crypto, no dependencies), so backups renew Google's access by themselves (see "Google Drive backup").
- Barcode scanning: expo-camera 57.0.x (camera permission text in app.config.ts). On the web it uses the browser's BarcodeDetector where there is one (Chrome on Android) and otherwise the barcode-detector polyfill (`barcode-detector` 3.2.5, pinned and listed directly so we can configure it). The polyfill's zxing WASM would load from a CDN by default; `src/platform/barcode.web.ts` points it at `public/zxing_reader.wasm` (copied by `scripts/copy-wasm.mjs`, precached), so scanning works offline with no third-party request. Needs HTTPS and camera permission.
- Food data: Open Food Facts public API, through `src/platform/foodApi.ts` (requests and response parsing are pure in `src/lib/off.ts`, with tests): product by barcode (`/api/v2/product/<code>.json`, trying the EAN-13/UPC-A twin and the UPC-A expansion of 8-digit UPC-E codes), full-text search (search.openfoodfacts.org, falling back to the legacy `/cgi/search.pl` on any failure, with a longer timeout). Names: the main name, then the product's language (`lc`), English, other languages, then the brand or barcode, so a product with nutrition always logs. Errors are told apart: offline (the device), unreachable, slow, rate-limited (429), server. Only products you log or open are saved (in `foods`, by barcode). Search runs on Enter / the button, not per keystroke (Open Food Facts rate-limits searches). Native requests send `User-Agent: PlusUltra/<version>`; browsers can't set it. The parsing follows Open Food Facts' documented format but hadn't yet been checked against the live API when written: this cloud environment blocked it (the "fitnessapp" cloud environment allows it).
- Before installing any package, check its current docs and compatibility with our Expo SDK version. If a library above is deprecated or incompatible, tell me and propose the replacement instead of silently swapping.
- No other dependencies without asking me first

## Core features (v1)
1. Onboarding: units. No calorie target or goal questions. (Native builds, Phase 5: a plain-language screen before the system prompt to save workouts to Health.)
2. Home (built, see "Home"): the first tab. Today's workout, this morning's weight, food eaten today (no target) and this week.
3. Food log (built, see "Food log"): meals (breakfast, lunch, dinner, snacks); Open Food Facts search; barcode scan; custom foods; serving size editing; recents and favourites; copy yesterday's meal; quick add. Planned next: a nutrition-label photo scanner (paid, see Roadmap).
4. Schedule and calendar (built, see "Schedule and calendar"): a weekly schedule of your templates, a month calendar of trained, missed and planned days on History, and a screen per day with its workouts and food.
5. Workouts: a hand-authored exercise library (see "Exercise library"), log sets × reps × weight, templates, rest timer (with haptics and a local notification if backgrounded), personal records per exercise, estimated calories burned. Optionally write completed workouts to Apple Health / Health Connect (user toggle).
6. Body weight (built, see "Body weight"): one morning weigh-in a day, logged from Home, with a 7-day average trend. Optional measurements later.
7. Progress: workout progress (see "Progress") with a body weight row at the top; calories join in Phase 4.
8. Profile (opens from your photo on Home; see "Profile"): your name and photo, badges, days trained and shortcuts. Settings opens from it (the gear): units, colour scheme, rest timer, backup, export/import JSON, reset data (health permission status with the native builds).

## Design direction
- Design sources: `design/plus-ultra/` (logo SVGs, app icon SVGs, `badge-emblem-reference.html`; the approved screen screenshots belong in `design/plus-ultra/reference/`). Built screenshots: `design/plus-ultra/built/` (`node scripts/screens.mjs` after `npm run build:web`, with dist/ served on port 4173). The earlier Ignite designs stay in `design/ignite/` for history.
- Bold, high-contrast, fast. Big condensed numerals, one accent per colour scheme. No emoji; no gradients except the badge emblems and the Ultraviolet sheets (stages 2–3).
- **Dark only.** There is no light mode and the OS light/dark setting is ignored. The old `settings.theme` column stays in the schema, but nothing reads it.
- Type (load only these weights):
  - Display and all numbers: Barlow Condensed 700, 800, 700 italic, 800 italic (`@expo-google-fonts/barlow-condensed`). Tabular numerals for every number.
  - UI and body: Barlow 400, 500, 600, 700 (`@expo-google-fonts/barlow`).
  - Screen titles and big labels: uppercase condensed 800 italic. Small labels: Barlow 700 uppercase, letter-spacing ~0.12em.
- Brand purple #8E48C0 is used for the logo, the app icon, the badge enamel, and (by the owner's choice) the main buttons of the Ultraviolet scheme. It is not a UI colour anywhere else (`brand.purple` in tokens.ts).
- Logo: `design/plus-ultra/logo-wordmark-*.svg`. In the app (the splash shown while the log opens, and Settings → About), the `Logo` component draws the two-tone wordmark: "PLUS" in brand purple, "LTRA" in the active scheme's accent. Its paths are generated by `scripts/gen-logo.mjs`, with the transforms baked in so web and native render identically.
- App icon: `design/plus-ultra/app-icon.svg` / `app-icon-maskable.svg`. `scripts/make-icons.mjs` rasterises them with the local Chromium (no extra dependency) into the PWA icons (192, 512, maskable 512, apple-touch 180, favicon), the native icon, the Android adaptive layers (purple background) and the splash image. Each colour scheme also has its own icon set: the same artwork recoloured from `design/plus-ultra/scheme-icons.json` (background, "U", "LTRA"; Neon keeps the brand icon, the others sit on the app's black with "LTRA" in the accent and "U" in the button colour where the scheme has its own), rendered to `public/icons/<scheme>/` with `public/manifests/<scheme>.webmanifest` (same `id`, so it's the same app). `applyShellIcons` (src/platform/shell) points `apple-touch-icon`, the favicon and the manifest link at the active scheme, so the scheme picked when adding to the home screen decides the installed icon; changing it later means removing and re-adding the app (back up first: on iPhone that deletes its data). The service worker doesn't precache the other schemes' sets. Native builds keep one icon (switchable icons are a native feature for later). `src/theme/schemeIcons.test.ts` keeps the colours, files and manifests in sync with the schemes.

### Colour schemes (Settings → Appearance)
One token object per scheme in `src/theme`: `schemes.ts` holds the base values and `tokens.ts` builds `themes`. Components read tokens from `useTheme()` and never hard-code colours.

| Token | Neon (default) | Ultraviolet | Volt | Mono | Coral |
|---|---|---|---|---|---|
| bg | #0E0E10 | #0E0E10 | #0E0E10 | #0B0B0C | #0E0E10 |
| surface | #17171A | #17171A | #17171A | #161617 | #17171A |
| raised | #222226 | #222226 | #222226 | #222224 | #222226 |
| currentRow (`current`) | #1D1D21 | #1D1D21 | #1D1D21 | #1C1C1E | #1D1D21 |
| hairline (`line`) | #2E2E33 | #2E2E33 | #2E2E33 | #2C2C2E | #2E2E33 |
| outline | #3A3A40 | #3A3A40 | #3A3A40 | #3A3A3D | #3A3A40 |
| text (`ink`) | #F4F1EA | #F4F1EA | #F4F1EA | #FFFFFF | #F4F1EA |
| secondary (`muted`) | #A09C94 | #A09C94 | #A09C94 | #9A9A9E | #A09C94 |
| figureBody (atlas slate) | #38424A | #38424A | #38424A | #38424A | #38424A |
| accent | #39FF14 | #2EE6FF | #E4FF1A | #FFFFFF | #FF6B5A |
| primary (main buttons) | = accent | #8E48C0 (brand purple) | = accent | = accent | = accent |

BakuDeku (sixth scheme, the owner's): Neon's neutrals, accent #FF8A1F (orange), primary and second #1FAF72 (green) with dark text.

A scheme may set a `second` colour (default: the accent) for completion and progress: `second` / `secondText` drive the completed-set ticks (`tick` / `onTick`), the rest countdown bars, the exercise progress dashes, the current set (outline, number, NOW) and the accent-outline buttons (Finish, Skip). Labels, the active tab, the muscle figure, PR tags and the PLUS ULTRA banner keep the accent. BakuDeku uses it so green carries the workout screen and orange stays for details.

Ultraviolet uses Neon's black neutrals (its earlier dark-blue backgrounds were dropped at the owner's request): cyan accent, purple main buttons with white text.

A sixth "Custom" scheme (stage 3) uses Neon's neutral tokens with an accent the user picks.

Derived tokens (pure functions in `/src/lib/theme`, with tests):
- `onAccent`: whichever of #0E0E10 or #FFFFFF has the higher contrast on the accent.
- `accentText` (accent ink): the accent lightened toward white until it reaches ≥ 4.5:1 on bg, surface, raised and the current row. Used for all small accent text.
- `accent` itself is lightened only if it would fall below 3:1 as a graphic. None of the five schemes needs this; it matters for Custom colours.
- `figurePrimary`: the accent mixed 15% toward the atlas's lightest tone, kept at 3:1 on figureBody. `figureSecondary`: that mixed 45% toward figureBody.
- `listText` (text mixed halfway to secondary) and `times` (the "×" grey) are derived and lifted to 4.5:1.
- `src/theme/contrast.test.ts` checks every text/background pair in every scheme (4.5:1 small text, 3:1 large text and UI graphics). It fails the build if one misses, and prints the ratios table.

How colour is used:
- Filled primary buttons (Start workout, Complete set, keypad Done, summary Done, Use this colour): `primary` background (the accent, or the scheme's own button colour: Ultraviolet's purple), `onPrimary` text (whichever of #0E0E10 / #FFFFFF contrasts more), no text outline. `primary` is kept at 3:1 on bg and surface.
- Secondary buttons: transparent with a 1.5px `outline` border. Finish and Skip: accent outline and accent ink.
- The accent also drives:
  - labels like "UP NEXT" and "SET 2 OF 3" (accent ink);
  - progress bars and dashes, the rest countdown bar;
  - the active tab and the current-set outline;
  - completed-set ticks (accent circle, onAccent check);
  - muscle-figure primary fills;
  - the PLUS ULTRA banner (accent background, onAccent text).
- Switching scheme applies instantly, without a reload. On web, `<meta name="theme-color">`, the page background and the focus ring follow the active scheme.

Appearance:
- Settings → Appearance shows the selectable scheme cards (Neon, Ultraviolet, Volt, Mono, Coral, BakuDeku) in a 3-column grid, filled left to right.
- Each card previews the scheme: its background, a raised card with an accent dot and bar, and a main button (`primary`). The name is in condensed italic.
- The selected card has a 2px accent border, a check and "SELECTED".
- Below the grid: "Plus Ultra is dark by design, so your colour always pops."
- The scheme is stored in `settings.color_scheme` (default `neon`) and included in JSON export/import. A stored scheme that isn't selectable (an unknown value) falls back to Neon.

### Badges (stage 2)
- Principles: reward consistency and effort, never punish rest (badges never use daily streaks; Consistency counts weeks). The one daily streak is Home's logging streak, which a rest day keeps when you log food or your weight. Badges are awarded when a workout finishes, never mid-set. Once earned a badge is kept, even if the workouts behind it are edited or deleted; only "Reset data" removes badges. Names are original; "Plus Ultra" appears only in the PR category.
- Definitions: `/src/lib/badges/definitions.ts` (id, name, description, category, icon, bar label, tier 1–4 = Bronze/Silver/Gold/Diamond, target, pure progress function). 26 badges:
  - Milestones (dumbbell; finished workouts): First Rep 1, Ten Down 10 (Bronze), Quarter Century 25, Half Hundred 50 (Silver), Centurion 100 (Gold), Iron Regular 250 (Diamond).
  - Consistency (flame; consecutive Monday-start weeks with 2+ finished workouts, the current week counts once it reaches 2; earned from the best run, progress shows the run you can still extend): Two-Week Run 2, Month Strong 4 (Bronze), Eight-Week Engine 8, Quarter Year 13 (Silver), Half-Year Hero 26 (Gold), Year of Iron 52 (Diamond).
  - Plus Ultra (bolt; one record = an exercise in a workout with a set that beats its best by the PR rule (see "Personal records"); warm-ups never count; an exercise's first session is its baseline): Plus Ultra 1 (Bronze), Beyond ×10 (Silver), Beyond ×50 (Gold), Clean Sweep (a record on every trained exercise of a workout, 3+ exercises; Gold).
  - Volume (kettlebell; total kg by the volume rules, lb in imperial): 10 t (Bronze, "about two elephants"), 50 t (Silver, a battle tank), 100 t (Gold, a blue whale), 500 t (Gold, more than a loaded jumbo jet), 1,000 t (Diamond, ten blue whales).
  - Habits: Early Riser (sun; 5 workouts finished before 08:00 local), Night Shift (moon; 5 finished from 21:00), Comeback (return; a workout 14+ days after the previous one), No Set Left Behind (check; a template workout with every planned set completed; planned counts are stored at start in `workouts.planned_sets` / `workout_exercises.planned_sets` because finishing drops skipped sets), Full Rotation (loop; every current template within one Monday-start week, 2+ templates).
- Evaluation: `replayBadgeStats` replays finished workouts in start order; `evaluateBadges` returns each badge's first earning workout (idempotent). The repository (`repos.badges`) stores them in `badges_earned` (badge_id unique, earned_at = that workout's end, workout_id nullable). Evaluated after every finish and after an import. The first launch of the feature (`app_state.badges_version` < 1) and every import award already-earned badges silently in one batch and set `app_state.badges_notice`, shown once as "You've already earned N badges" on Train. `badges_earned` is in the JSON export (version 2; version-1 exports import without it).
- Emblem: `src/components/Badge.tsx` reproduces `design/plus-ultra/badge-emblem-reference.html` exactly (hexagon, tier metal rim and bevel, purple enamel, filled icon set except loop and return which use the outline set, 1–4 stars on the arc, diamond sparkles, number bar in Barlow Condensed 800 italic; locked = gunmetal, dark enamel, grey icon, no stars). The earn reveal is one 1.3 s shine sweep, skipped with reduce motion.
- Screens: BADGES EARNED on Workout complete (staggered reveal with shine and a strong haptic), the Next badge card on Train, the badge case (`/badges`, "N / 26 EARNED", from Train, History and Workout complete), badge detail (`/badges/detail?id=`). Every emblem has an accessible label such as "Centurion badge, gold, locked, 37 of 100 workouts".

### Shape, motion, navigation
- Radii: cards 20–22px, buttons 14–18px, rows 12px. Primary buttons are ≥ 64px tall (Complete set 68px). All tap targets are ≥ 48px.
- Calm surfaces (the owner's "less cheap" pass, after WHOOP-style references; ideas only, never its look): cards are filled `surface` with no outline (an accent border only where it means something: today, the records card); screen titles 38px and Train's 44px (condensed 800 italic); lists of links are `NavRow`s in a card (accent icon, uppercase label, value, chevron), never underlined text links; list items sit in one card with inset hairlines (e.g. `FoodListRow`: name, brand, kcal on the right with "per 100 g"); search boxes are `SearchField` (filled, rounded, accent border when focused; its input opts out of the square focus ring with `data-bare`); segmented controls show the selected option as a filled `raised` pill with accent text, no outline; a screen's few extra actions are even tiles (icon over label), not wrapping outlined buttons.
- Motion: 120–200ms, a slight spring when a set completes, and the PR banner slides in. Strong haptic on set complete and PR (native); `navigator.vibrate` on Android web.
- Tabs: Home, Train, Food, History, Progress (icon + uppercase label, active in accent) in a floating pill (`raised`, hairline border, above the home indicator); a minimised workout shows as a pill just above it. Five labelled tabs is the most that fits a phone, so Profile (from your photo on Home), Settings (from Profile's gear) and the exercise library (from Train and Profile) are hidden tabs; their parent tab stays lit (`alsoFor`: Home for /profile and /settings, Train for /exercises). Home is `/`, so the app opens on it.
- The active workout is a focus mode, one exercise at a time:
  - Swipe, the progress dashes, or ← / → on desktop move between exercises.
  - After an exercise's last set, it advances when rest ends.
  - Touch devices log with the in-app keypad (no system keyboard). Desktop types into the value boxes: Enter completes the set, Escape closes sheets.
- Respect safe areas and Dynamic Type / font scaling.

## Personal records
- One rule everywhere (the PLUS ULTRA banner, set-row tags, the summary, exercise detail, badges, History and Progress): `detectPR(set, history, exercise)` in `/src/lib/prs.ts`. A completed working set is a PR when it beats the previous best weight, or matches it with more reps. Reps-only exercises: most reps; holds: longest (holds fire the banner but don't count towards PR totals or badges).
- Direction: `exercises.direction` is `higher` (default) or `lower` for assisted movements, where less assistance is better ("Least assistance").
- Series: the working weight (first completed working set of a session) moving more than 40% from the previous session (`|next − prev| / prev > 0.4`) is a new setup. That session is the baseline of a new series; PR history, Progress start/best/gain all use the current series. An exercise's first session is always a baseline.
- `replayPRs(history)` replays finished workouts incrementally (per exercise: one PR per workout). Badges, History and Progress count from it, so their numbers agree.

## Progress
- The tab shows: a header ("X sessions and Y PRs this year. Biggest jump: <lift>, up Z%."), four all-time tiles (Sessions, PRs, Completion, Lifts up 50%+ of N), lift progression (muscle-group tabs, lift pills, a working-weight line chart with the best point marked, a tap readout, the line broken at setup changes; Start / Best / Last logged / Gain below), strength gain by lift (bars sorted by gain), sessions and PRs per month (last 12 months), and a table of every lift (Last in accent ink when below best). Empty state: "Log your first workout to see progress here."
- Calculations are pure in `/src/lib/progress` (with tests): working weight, start/best/last/gain per lift (direction-aware, current series), lifts need 4+ sessions, sessions = days with a completed exercise, completion = done / planned exercises, monthly rollups (sessions, completion, PRs, leg days). Muscle groups come from the primary muscle (`muscleGroupOf`).
- Data: `repos.progress.summary(today)` builds from the shared history loader (`src/db/repos/history.ts`, 3 queries), also used by badges and `workouts.history()`. Live via `useLive`, so finishing a workout updates Progress at once.
- Planned exercises: `workouts.planned_exercises` is set when a workout starts from a template or a repeat (finishing drops skipped exercises).
- Charts (`src/features/progress/charts.tsx`): single series in the scheme accent, text in text tokens, 2px lines, columns ≤ 24px with a 4px rounded end, hairline grids, sized from their container (readable at 375px). Every value is also in the stats or the table, so tapping is never required.

### Gym log import (one-time)
- Hidden tool: tap the version line in Settings → About five times, then "Import gym log (JSON)". Input: `{ units, sessions: [{ date, day, note, exercises: [{ done, pr, raw, variants: [{ name, weight_kg, reps }] }] }] }`.
- `planGymLog` (`/src/lib/progress/gymlog.ts`) plans; `importGymLog` (`src/db/repos/progress.ts`) writes in one transaction. Each session becomes a finished workout (local 18:00, no duration; `import_key` = `gym-log:<date>:<n>`, unique, so re-running skips what's there). Each variant is a set; variants without a weight are skipped; `done: false` keeps the sets as planned (not completed); `pr` and `done` are kept in `workout_exercises.logged_pr` / `logged_done` for history only (PRs are always detected). `raw` goes to the exercise notes, `note` to the workout notes, `day` to the name (unless it's a weekday).
- Names map to canonical exercises (`/src/lib/progress/canonical.ts`, case-insensitive prefix with exclusions; seeded exercises are reused by slug). Unmatched names become their own exercise (slug `log:<name>`, `direction: lower` when the name says "assisted"). Badges are backfilled silently afterwards.

## Home
- `app/(tabs)/index.tsx`, the first tab (`/`). Header: the date, "HOME", and your photo (`Avatar`, else initials, else a person icon), which opens Profile.
- Streak bar (`src/features/home/StreakBar.tsx`, the owner's request, after a calorie app's week row; ideas only), straight under the header with no card. One button: it opens History (its label reads the streak, the best run and every day of the week).
  - This week as seven circles under M T W T F S S, with a flame on every day you logged something: a filled `tick` circle with a dark flame for days you trained, an accent ring with an accent flame for days you only logged food or your weight. Without a log: today ringed in the accent (its letter in accent ink), planned days dashed in the accent, missed days a plain `outline` ring (never red), other days a hairline ring with the date.
  - After a hairline divider, the day streak: a flame (filled accent when lit, muted outline at 0) with the number of days in a row in a pill.
  - One line under it (`streakMessage`): "Log a workout, food or your weight today to start a streak.", "… to make it 5 days.", "Logged today. 5 days in a row." It only ever says what keeps the streak going, never what was lost.
  - The rule (`dayStreak` in `/src/lib/streak.ts`, with tests; the owner chose it over a weekly streak and over training days only): days in a row with anything logged (a finished workout, a food entry or a weigh-in). Until something is logged today the streak runs to yesterday, so it never drops mid-day. A rest day keeps it when you log your weight or meals, so it rewards using the log, not training every day. The flame glyph has a side tongue and an inner cut-out so it reads as fire down to 18px.
- Cards, top to bottom:
  - Training: a running workout shows "Resume workout"; else today's plan from `useTodayPlan` (`src/features/workouts/useTodayPlan.ts`, shared with Train): "Planned today" / "Up next" with the template, its muscles and Start workout ("N more planned today" opens Train); "Done for today" / "Rest day" with the next planned day; without templates, a way to Train.
  - Two tiles: Weight (`WeightCard`: last weigh-in, change over 7 days, a 30-day sparkline of the 7-day average; "Log today" until today is logged; opens /weight) and Food today (kcal and P/C/F grams, or "Nothing logged yet" with Add food; opens Food).
  - This week (`WeekStrip` in `src/features/history/Calendar.tsx`, kept at the owner's request alongside the streak): "N days trained" (or "N of M planned"), Mo–Su with the calendar's marks (tick trained, ring missed, dot planned, today boxed); a day opens its day screen, the title opens History.
- Badge notices, the install nudge and the backup reminder stay on Train.

## Body weight
- Table `body_weights` (migration 0007): one row per local date (unique), `weight_kg` (always kg, > 0). Logging again the same day replaces it. In the JSON export (version 5; older versions import without it), Drive backups, and cleared by Reset.
- Maths pure in `/src/lib/weight.ts` (with tests): body weight shown to 0.1 in the user's units (not the 0.25 rounding of lifting weights), `parseBodyWeight` (comma or dot; 20–400 kg, else a typo), the trailing 7-day average (`averageOn`, `trend`: the mean of the weigh-ins in the 7 days up to a date, missed days skipped), ranges 1M / 3M / 6M / 1Y / All (averages still use days before a range), `weightSummary` (latest, today, average, change over 7 and 30 days, anchored on the latest weigh-in) and `rangeStats` (lowest, highest, change in trend). Changes are signed with a true minus and shown neutrally: no goal weight, no good or bad colours (the app logs; it never plans).
- Repository `repos.weight`: all (oldest first), on(date), log(date, kg), update(date, {date, kg}), remove(date). `WeightInputError` for a bad date or an implausible weight.
- Weigh-in sheet (`src/features/weight/WeightSheet.tsx`): Today / Yesterday, prefilled with the last weigh-in, ±0.1 / ±0.5 chips; touch devices get an in-sheet number pad (no system keyboard), desktop types (Enter saves). Saving over an existing day says so. Editing (from the weight screen) can delete.
- Weight screen (`/weight`, a root route): last weigh-in, 7-day average, 7- and 30-day change, Log / Edit today's weight; range pills; the chart (`src/features/weight/charts.tsx`: weigh-ins as small grey dots, the 7-day average as the accent line, tap readout); Change / Lowest / Highest tiles; every weigh-in in the range (newest first, tap to edit). Empty state explains morning weigh-ins.
- Also on Progress (a full-width `WeightCard` at the top, even before any workout), Profile (Body weight row) and the History day screen (the day's weigh-in).
- No reminders yet: a web app can't remind you each morning without a push server. Home asks ("Log today") until it's logged.

## Profile
- Profile (`app/(tabs)/profile`, a hidden tab) opens from your photo at the top of Home; its Back returns to Home. A gear (top right) opens Settings (`/settings`, a hidden tab whose Back returns to Profile). The avatar is `src/features/profile/Avatar.tsx` (shared with Home).
- Header: avatar (your photo, else initials, else a person icon; accent ring), your name ("Add your name" until set) and "Training since <Mon YYYY>" (first finished workout), with Edit.
- Edit profile (sheet): name (trimmed, max 40) and photo: "Choose from library" (camera roll: the picker without `capture`) or "Take a photo" (`capture`), and Remove. The web photo store, like exercise photos: never in SQLite. Stored in `settings.profile_name` / `settings.profile_photo_id` (migration 0006), so they travel in exports and Drive backups (the photo included). Never sent anywhere else.
- Two tiles: Badges (your latest earned emblem, else the next one, and "N / 26"; opens the badge case) and Days trained (big number, workouts below; opens History).
- Rows (`NavRow`): Personal records (total; Progress), Body weight (last weigh-in or "Not logged"; /weight), Weekly schedule (training days or "Not set"), Exercise library, Google Drive backup (Automatic / On / Off; Settings).
- No scores; the one streak is the day streak on Home (see Badges principles). Numbers are pure in `/src/lib/profile.ts` (with tests).

## Schedule and calendar
- **Weekly schedule** (`/schedule`, from "Weekly schedule" on Train and Profile, and "Schedule" on the calendar): Monday–Sunday, one or more templates per day; an empty day is a rest day. Every change saves at once. Remove the last template from a day to make it a rest day; "Clear schedule" empties the week.
- **Versions:** `schedules` (effective_from, unique) and `schedule_items` (weekday Mon=1…Sun=7, template_id set null on delete, template_name kept, position). A save starts a version from today (a second save the same day replaces it; going back to the previous plan drops it), so past days are judged against the plan they had. Deleting a template takes it off the plan from that day (`dropTemplateFromSchedule`); renames show everywhere and update the kept name. In the JSON export (version 4; older versions import without it) and cleared by Reset.
- **Rules** (pure, `/src/lib/schedule.ts`, with tests): a day is *trained* when any workout finished that day (planned or not), *missed* when a past day had something planned and no workout, *planned* for today or later with something planned, otherwise *rest*. Today is never missed. Before the first version nothing is planned.
- **Train:** with a schedule, today's planned templates are up next ("Planned today", then "Also today"); once they're done, "Done for today"; on a rest day, "Rest day". Both name the next planned day ("Next: Arms, Thursday."). Any template can still be started. Without a schedule, the template done least recently is up next (`trainPlan` in `/src/lib/train.ts`).
- **Calendar** (top of History, `src/features/history/Calendar.tsx`): three tiles first: This week (days trained, "of N planned" with a schedule), This month and Total (days trained; two workouts in a day count once; `attendance` in `/src/lib/schedule.ts`). Then a Monday-start month card: "‹ Nov 2026 ›" (up to 3 months ahead; tap the title for this month) with a "Schedule ✎" link to the builder, "Mo Tu We…" headings, big day numbers, and one mark under each: a tick (`second`) for trained, a small ring (secondary text colour) for missed, an accent dot for planned; today is boxed in the accent. A legend below. Days with food logged aren't marked (they're in the day screen and the accessible label). Every day is a button with a full label ("Friday 11 December: missed; planned: Back & Chest").
- **Day screen** (`/history/day?date=`): status (Trained / Missed / Planned / Rest day with what was planned), that day's workouts (time, volume, duration, PRs; open or repeat), and its food (totals, meals, entries) with "Open in Food", which opens the Food tab on that date (`/food?date=`). Previous / next day buttons.
- No scores: missed days are shown plainly, never punished. The day streak on Home counts any logging (food or a weigh-in keeps a rest day), so a missed planned workout doesn't break it on its own.

## Food log
- Tables: `foods` (Open Food Facts products you've used or opened, cached by unique barcode, and foods you made; nutrition per `basis`: per 100 g/ml or per serving, with an optional serving size and label; favourite, last used, use count) and `food_entries` (date, meal, position, amount + unit, and the **totals for that amount** stored on the entry, so editing or deleting a food never changes your log; `food_id` is null for quick adds and once the food is deleted). Both are in the JSON export (version 3; versions 1–2 import without them) and cleared by Reset.
- Maths are pure in `/src/lib/nutrition.ts` (with tests): units a food can be logged in (`unitsFor`), scaling (`nutrientsFor`), totals, energy split (protein and carbs 4 kcal/g, fat 9), formatting, serving-size parsing, Open Food Facts normalisation (`foodFromOff`: per-100 values when present, else per serving; kJ converted when kcal is missing; first brand), barcode normalisation.
- Repositories: `repos.foods` (recents, favourites, mine, local search, saveFromOff, create/update/remove, setFavourite) and `repos.diary` (day by meal with totals, add, quickAdd, update amount/unit/meal, remove, copyMeal from yesterday, hasMeal).
- Screens: the Food tab (day switcher, totals with macro bars, the four meals, Add food and "Copy yesterday"), `/food/add` (your foods filter as you type; Open Food Facts on Enter; Scan / Quick add / New food tiles; Recent / Favourites / My foods), `/food/item` (log or edit: live kcal and macros, amount and unit, meal, favourite, edit food, delete entry), `/food/edit` (create or edit a food from a label; barcode optional and unique), `/food/quick`, `/food/scan` (camera + typed barcode; saved foods first, then Open Food Facts; not found or missing nutrition → create it with the barcode filled in; offline explained).
- No targets anywhere: totals show what was eaten, never what's "left".

## Google Drive backup
- Settings → Google Drive backup: Sign in with Google, then Back up now, Restore (replaces this device's data), Delete backup (from Drive), Sign out (revokes the token; the backup and the device's data stay). On signing in, if Drive already has a backup, "Backup found" offers to restore it. Train shows a reminder when signed in, with changes not backed up for over 24 h.
- One file, `plus-ultra-backup.json`, in the user's Drive **app folder** (`drive.appdata` scope: only Plus Ultra can see it, and it never sees other files). Its content is exactly the Export JSON (tables + photos), built and restored by `src/features/backup/exportFile.ts`, shared with Settings → Export/Import.
- Google Cloud project "Plus Ultra": OAuth client "Plus Ultra web" (Web application; client ID in `src/config/google.ts`, public by design). Scopes: `drive.appdata`, `openid`, `userinfo.email`. Authorized JavaScript origins must list every site that signs in (the Vercel address, `http://localhost:8081`); the claude.ai preview can't sign in. Publishing status "Testing": only listed test users can sign in, and Google ends refresh tokens after 7 days (then backups pause and ask for one tap) until the app is published (launch prep).
- **Automatic backups (token helper).** The client secret lives only in Vercel's environment variables (`GOOGLE_CLIENT_SECRET`, never in the repo or the app). `api/google-token.ts` (a Vercel function; the logic, with tests, in `server/googleToken.ts`):
  - GET → `{ ready }` (is the secret set).
  - POST `exchange` swaps the sign-in code (GIS code model, popup, `redirect_uri: postmessage`) for tokens and returns the access token plus the refresh token **sealed** (AES-256-GCM, key derived from the client secret with HKDF). With no refresh token in the answer it revokes that grant and answers 409, so the next tap brings one ("confirm once more").
  - POST `refresh` unseals it and returns a new access token (401 `revoked` when Google refuses: the device forgets it). POST `revoke` revokes it at Google (sign out).
  - Only the app's own origin may call it; nothing is stored on the server; tokens are never logged. The service worker never handles `/api/`.
  - The device keeps only the sealed blob (`plus-ultra-google` in `src/platform/kv`, never in the database or backups). Rotating the client secret makes old blobs unreadable: devices sign in again.
- Web sign-in (`src/platform/googleAuth.web.ts`): with the helper ready, the code model above; without it (local dev, or before the secret is set), the token model: an access token of about an hour, no refresh token.
- Automatic backups (`src/features/backup/service.ts`): ~20 s after changes, and 3 s after the app opens or comes back to the front when there are changes not yet backed up. With the helper they renew access silently, so they always run while the app is open (web apps can't run while closed); without it, only while the last token is valid, then they wait for a tap (Settings, or the Train reminder). Skipped when nothing changed (fingerprint of the tables minus app_state, `src/lib/backup.ts`). One upload at a time. Signed in before the helper existed: Settings offers "Turn on automatic backups" (one confirmation). If Google ends the access: "Automatic backups are paused: Google needs you to sign in again. Tap Back up now." Native sign-in (`googleAuth.native.ts`) comes with the native builds (Phase 5).
- Drive REST calls (`src/platform/drive.ts`): find (files.list in `appDataFolder`), upload (multipart up to 4.5 MB, resumable above), download (`alt=media`), delete, userinfo. Errors map to clear messages (expired sign-in, Drive API disabled, Drive full, offline).
- Sign-in state (email, file id, last backup, fingerprint) lives on the device (`src/platform/kv.*`, localStorage on the web), never in the database, so it doesn't travel inside backups.
- Backups contain the app's own logs only. Health data read from Apple Health / Health Connect (Phase 5) must stay out of them.

## Platform & compliance
- iOS: HealthKit entitlement, NSHealthShareUsageDescription and NSHealthUpdateUsageDescription with clear human wording, configured through app.config.ts, not by hand-editing native folders.
- Android: Health Connect permissions (exercise sessions, write only), the required permissions rationale screen/intent, and handling for devices where Health Connect isn't installed (link to install it).
- Health data is never sent anywhere; state this in the permission copy.

## Engineering rules
- Business logic (calorie maths, PR detection, averages, date handling) lives in /src/lib with Jest unit tests.
- No platform forks in feature code. Platform differences live only in small adapters in /src/platform, /src/health and /src/db, using `*.web.ts` / `*.native.ts` files. Screens and components never branch on `Platform.OS` for behaviour.
- Health integration has a mock implementation used when running tests or when native modules are unavailable, so UI can be developed without a device.
- Store dates as ISO local-date strings (YYYY-MM-DD).
- Every screen has empty, loading, error, and permission-denied states where relevant.
- Accessible: labels, 44pt tap targets, WCAG AA contrast.
- After each phase: run type-check and tests, confirm the web static export builds, fix all errors, then summarise what was built and exactly what I should test, using the checklist in "Web first → Device testing" (plus native devices once native builds are in scope).

## Commands
- `npm install`: also copies the sql.js WASM into `public/` (postinstall).
- `npm run web`: dev server. `npm start`: Expo Go (scan the QR code on your phone).
- `npm run typecheck`, `npm test` (Jest), `npm run lint`.
- `npm run build:web`: static export to `dist/` plus the generated service worker (`dist/sw.js`).
- `npm run test:e2e`: Playwright against `dist/` (build first). Set `PW_CHROMIUM_PATH` to use a preinstalled Chromium.
- `npm run db:generate`: new Drizzle migration after a schema change (both engines use it).
- `npm run gymlog:check`: imports `gym-log-2026.json` from the repo root (when present) into a test database and prints the Progress numbers per lift; skipped without the file.
- `node scripts/sample-gymlog.mjs [out.json]`: writes the synthetic sample gym log used by the e2e test and screenshots (`e2e/fixtures/gym-log-sample.json`).
- `npm run build:preview`: the app as one self-contained page (`dist-preview/plus-ultra.html`) for the private claude.ai preview: scripts, fonts and sql.js inlined (WASM where allowed, asm.js fallback), no service worker.
- `node scripts/screens.mjs [Neon Volt Mono Coral]`: renders the screens at 390px into `design/plus-ultra/built/` (every screen in Neon including the badge, schedule, calendar and day screens; the main ones, Progress and the calendar in the other schemes; needs `dist/` served on port 4173). `SCREENS_ONLY=schedule` renders just the schedule and calendar screens; `SCREENS_ONLY=home` just Home (every scheme) and, in Neon, the weigh-in sheet and the weight screen (70 sample weigh-ins imported through Settings → Import, plus the sample gym log; the clock is Sunday 29 November, so the streak bar shows a full week of flames).
- `node scripts/make-icons.mjs`: icons and splash from `design/plus-ultra/`. `node scripts/gen-logo.mjs`: regenerates the logo paths.
- Package installs in this environment: `EXPO_OFFLINE=1 npx expo install <pkg>` (the Expo version API is blocked here).

## Implementation notes (Phase 1)
- Routes live in `/app`. Records are addressed with query params (`/exercises/detail?id=3`, `/history/workout?id=5`), not `[id]` segments, so the static export works on any static host and offline without rewrite rules.
- Tabs use Expo Router's headless tabs (`expo-router/ui`) so the minimised-workout bar can sit above a custom tab bar.
- Live data: `useLive(selector, deps)` re-runs synchronous repository reads after every write, but only on the focused screen (others catch up when refocused), and keeps the previous result when it's structurally equal so unaffected components don't re-render. `useRepos()` for event handlers (doesn't re-render on writes). Keep per-second clocks in small components (`ElapsedText`) so they don't re-render whole screens.
- Web accessibility state uses RN's `aria-*` props (`aria-checked`, `aria-selected`); `accessibilityState` alone doesn't reach the DOM in react-native-web. Elements that must be skipped by Tab use `tabIndex={-1}`.

## Roadmap
- **Phase 1:** foundation + workouts (web-first, phone-first), redesigned in three stages: 1) design system, colour schemes and screens; 2) badges; 3) custom colour (Ultraviolet is selectable already, by the owner's choice). Progress (workouts) and Home shipped ahead of Phase 4.
- **Phase 2:** onboarding (no calorie target). Body weight: **built** (Home, /weight, Progress).
- **Phase 3:** food log (Open Food Facts search, barcode scanning, custom foods): **built**. Google sign-in with backup/restore to the user's own Google Drive: **built** (web). Then: the nutrition-label photo scanner behind a paywall (web: Stripe or a merchant of record, checked by a small Vercel function; app stores later via their in-app purchases); launch prep (own domain, privacy policy, Google sign-in review, scanner limits). The paid tier must not be called "Plus Ultra".
- **Phase 4:** calories on Progress (Home is built).
- **Phase 5:** native iOS/Android builds + optional workout write-back to Apple Health / Health Connect. (Steps are off the plan for now.)

## Exercise library
- Hand-authored. The app ships no third-party exercise data, illustrations or photos. You can add custom exercises in the app.
- Seeded once from /src/db/seed, gated by `app_state.seed_version`, so a seeded template or exercise you delete stays deleted. There are 12 exercises and two editable, deletable templates:
  - **Back & Chest:** Incline Dumbbell Bench Press, Flat Chest Press, Lat Pulldown, Close Grip Row, Upper Back Row.
  - **Arms:** Tricep Pushdown, Weighted Dips, Lateral Raise, Shoulder Press, Hammer Curl, Preacher Curl, Bicep Curl.
  - Every template exercise is 3 sets × 8–12 reps.
- Exercise fields:
  - `primary_muscles` / `secondary_muscles`: JSON arrays of muscle keys (every key is a region of the muscle figure).
  - `equipment`: dumbbell, machine, cable, ez_bar, bodyweight, barbell, kettlebell or other.
  - `log_type`: weight_reps, reps, bodyweight_added or duration. With `bodyweight_added`, reps are required and the weight input is optional and labelled "added".
  - `load_mode`: total or per_dumbbell. With per_dumbbell, the input is labelled "kg each" / "lb each", volume counts the weight ×2, and PRs show the weight as entered ("22.5 kg each").
  - Also `default_rest_sec`, `cues` (JSON array of short lines) and `photo_id`.
- Rest time priority: `workout_exercises.rest_sec` → `template_exercises.rest_sec` → `exercises.default_rest_sec` → `settings.default_rest_sec`. The template value is copied into the workout exercise when a workout starts from a template.
- Library grouping is derived, not stored. Exercises are grouped under the templates they belong to, in template order, plus "My exercises" for those in no template. There are no muscle or equipment filter chips.
- Visuals: every exercise visual goes through `getExerciseVisual(exercise, size)` in /src/lib/media, in this order:
  1. Your own photo.
  2. An illustration (the mapping is empty for now).
  3. The MuscleMap.
- Muscle figure (/src/components/MuscleMap): the owner's own "Muscle atlas", drawn in the "Plus Ultra" Figma file (frame "Muscle atlas").
  - Design source: `design/muscle-atlas/front.svg` and `back.svg` (exported from Figma, viewBox 0 0 180 486; the example highlight in Figma swapped back to the neutral greys). `node scripts/gen-atlas.mjs` turns them into `src/components/MuscleMap/atlas.ts` (don't edit that by hand). The earlier figures are archived in /design/archive (`muscle-figure-solid`, `muscle-map-outline`).
  - Style: full front and back bodies in slate grey with every muscle drawn as its own shape (tones 0–5 in `FIGURE`, src/theme/schemes.ts, the same in every scheme), separated by thin `FIGURE.line` strokes. Each SVG group is one muscle on one side ("Pectorals · R"); the generator merges the sides.
  - Highlights: primary `figurePrimary` (the scheme accent, softened 15% toward the figure, kept at 3:1 on the body), secondary `figureSecondary` (that mixed 45% toward the body). A highlighted muscle keeps the drawing's shading: each tone step darker in the atlas is 12% darker.
  - Every muscle key is a region: upper_chest and chest share Pectorals; front_delts and side_delts share Front and side deltoids (front view); rear_delts; traps (upper trapezius from the front, trapezius from the back); upper_back = Rhomboids; lats; lower_back = Spinal erectors; biceps (plus its edge from the back); triceps (back only); forearms (flexors front, extensors back); abs; obliques (plus the rear edge); glutes (maximus and medius); quads; hamstrings; adductors; calves (front calf; gastrocnemius and soleus from the back). Serratus, hands, hip flexors, knees, tibialis and feet are drawn but never highlighted. `atlas.test.ts` keeps the drawing, the muscle keys and `REGION_VISIBILITY` in sync.
  - Small size (44–84px tiles): a square crop of one view. Upper zone (shoulders to hips, with the forearms) unless leg muscles outweigh the rest (`smallZone`, ties go to upper), then hips to calves.
    - View choice: score = 2 × primary + secondary regions visible in that view. Partly visible regions (upper traps from the front, the biceps edge and obliques from the back, the front calf) count half, and ties go to front.
  - Large size (detail screen, exercise edit): full front and back side by side.
- Equipment glyphs: geometric, at most 4 strokes, 1.5px stroke at every size, readable at 20px. There are glyphs for dumbbell, cable, machine and kettlebell. Bodyweight, barbell, EZ bar and Other are text only; the barbell and EZ bar glyphs were dropped because they aren't readable at 20px.
- Photos:
  - Never store image data in SQLite. On web the photos live in a separate IndexedDB store; on native, in the file system. Both are keyed by `photo_id`.
  - Each photo is kept at two sizes: a thumbnail (~160px) and a detail image (~800px wide). WebP where the browser can encode it; Safari can't, so it falls back to JPEG.
  - JSON export and import include photos as base64.
  - Add one from the photo library or take one with the camera (exercise detail: buttons and the ⋯ menu; exercise edit). A photo that can't be used says why.
  - A photo replaces the MuscleMap as the thumbnail. The detail screen shows the photo with the MuscleMap beneath it.
  - Native photo capture needs expo-image-picker and expo-image-manipulator, so it is deferred to Phase 5.

## Web first
Phases 1–4 are built, used and tested as a website first. iOS and Android must still type-check, compile and run from the same codebase.

### Storage (decided)
- Feature code imports repositories from /src/db only (e.g. `workoutRepo`, `exerciseRepo`, `settingsRepo`). It never imports the Drizzle client or a storage engine.
- Engines: native uses `drizzle-orm/expo-sqlite`; web uses `drizzle-orm/sql-js` (sql.js, SQLite compiled to WASM, in memory) with persistence to IndexedDB. The client is chosen by `client.native.ts` / `client.web.ts`.
- Why not expo-sqlite on web: on SDK 57 its web support is marked **alpha**. It needs COOP/COEP headers for `SharedArrayBuffer`, and it keeps an exclusive OPFS lock, so only one tab can open the database. Safari lacks COEP `credentialless`, and `require-corp` would block Open Food Facts images.
- One schema and one set of migrations for both engines:
  - `drizzle-kit generate` (driver `expo`) produces `drizzle/migrations.js`. It is bundled on both platforms (`.sql` inlined with babel-plugin-inline-import).
  - A small shared migrator in /src/db/migrate.ts calls `dialect.migrate`. This is exactly what Drizzle's Expo migrator does, minus its React hook.
  - Verified with drizzle-orm 0.45.3 and sql.js 1.14.2. Migrations are idempotent, incremental migrations apply to a restored database, and export → re-import round-trips.
- Use the core query builder only (`select`/`insert`/`update`/`delete`, joins, `returning`). **Do not use the relational `db.query` API.** In drizzle-orm 0.45.3 the sql-js session drops the relational result mapper, so `db.query` returns unmapped rows on web. The client is created without the `schema` option, so `db.query` can't be used by mistake.
- SQLite: run `PRAGMA foreign_keys = ON` on every open. Bundled versions are 3.49+ on both engines. Timestamps are stored as integer epoch ms, dates as `YYYY-MM-DD` text, and weights in kg (converted for display).
- The sql.js WASM (`sql.js/dist/sql-wasm-browser.wasm`) is bundled with the app as a local asset and precached by the service worker. No CDN.
- Web persistence rules (never lose a logged set):
  - Every repository write marks the database dirty. A set change saves with a short trailing debounce (≤ 250ms, max wait 1s).
  - Force an immediate save on `visibilitychange` → hidden and on `pagehide`. iOS can kill a backgrounded page without warning.
  - Chrome drops an IndexedDB write that hasn't committed when the page unloads (reload, closing the tab). So on `pagehide` with unsaved changes the database is also written synchronously to localStorage (`plus-ultra-unsaved`); the next start prefers that snapshot, moves it into IndexedDB, and any later save removes it.
  - A save exports the database and writes it to IndexedDB in one transaction, then waits for `complete`.
  - On startup, load from IndexedDB, then run migrations and seed.
- Web Locks API: one tab owns the database. Another tab shows "open in another tab" with a "Use here instead" action; the tab that loses the lock stops writing and shows the same screen.
- Call `navigator.storage.persist()` after the first workout is saved. Record it in `app_state`.
- Safari can clear storage for sites that haven't been used in 7 days and aren't installed; installed home-screen apps are exempt. So:
  - Settings shows an install prompt (Android: `beforeinstallprompt`; iOS: Share → Add to Home Screen instructions) and the date of the last JSON export.
  - After the third finished workout, show a gentle nudge once, only if the app isn't running standalone and there has been no export in the last 14 days.

### Health on web
- The /src/health web implementation returns status `unavailable` (reason: `platform`). Its reads return `null`, and requesting permissions does nothing.
- On web, the "write workouts to Health" toggle is hidden and no health permission is ever requested.

### Web-specific behaviour (all via /src/platform adapters)
- Haptics: no-op on web.
- Rest timer: timestamp-based. The end time is stored and the remaining time is calculated from the clock, so the timer survives reloads.
  - Native: a local notification.
  - Web: on the first rest timer, show the same explanatory copy, then request Notification permission. When the tab is hidden and the timer ends, notify through the service worker registration.
  - If permission is denied or notifications are unsupported, show the countdown in the tab title ("0:45 · Rest") and restore the title afterwards.
  - When the timer ends in the foreground, call `navigator.vibrate` where supported (Android; iPhone web apps can't vibrate). If the Settings toggle "Rest timer sound" is on (off by default), also play a short soft tone generated with Web Audio. The audio context is unlocked on the tap that starts the rest.
  - Known limitation: mobile browsers suspend or throttle hidden pages. iOS only allows web notifications for installed home-screen apps. So background alerts on phones are best-effort without a push server. They are reliable on desktop, and keep-awake during a workout helps at the gym.
- Keep-awake during an active workout: Screen Wake Lock API on web, re-acquired on `visibilitychange`, silently skipped where unsupported. Native uses expo-keep-awake.
- Gestures are shortcuts only. Every swipe or long-press action has a visible control. Each row has a menu with delete and a warm-up toggle. On web, a delete icon button also appears on hover and focus.
- Full keyboard support:
  - In a set row, Tab moves weight → reps → complete.
  - ← / → move between exercises in the active workout (not while typing).
  - Enter completes the set and moves focus to the next set's weight.
  - Escape closes sheets and menus.
  - Focus rings are visible (accent, 2px).
- Inputs are at least 16px so iOS Safari doesn't zoom when an input is focused. Web gets pointer cursors and subtle hover states.

### Layout
- Mobile-first at 390px wide. On wider screens the app sits in a centred column (max 560px) on the app background, with the tab bar the same width as the column. No multi-column dashboards; it should still feel like the app. Respect `env(safe-area-inset-*)` in standalone PWA mode.

### PWA
- `public/manifest.webmanifest` with `display: standalone`, `start_url: /`, `background_color` and `theme_color` #0E0E10 (Neon). `app/+html.tsx` sets the same initial theme colour (updated at runtime for the active scheme) and `color-scheme: dark` and holds the manifest link, the apple-touch-icon and `viewport-fit=cover`.
- Icons come from `design/plus-ultra/app-icon.svg` and `app-icon-maskable.svg` (`scripts/make-icons.mjs`), exported to 192, 512, maskable 512, apple-touch 180 and a favicon.
- A hand-written service worker (no Workbox):
  - Precaches the exported app shell, fonts and WASM so the app opens offline at the gym.
  - Handles Open Food Facts requests network-first, with a cache fallback.
  - Uses a versioned cache that is replaced on each deploy.

### Deployment
- `npx expo export -p web` produces a static site in `dist/`.
- Simplest host: EAS Hosting (`npx eas-cli@latest deploy` after `npm run build:web`). Netlify and Cloudflare Pages use `public/_headers`; Vercel uses `vercel.json`. All serve `dist/` with no rewrites.
- Headers: sql.js needs no COOP/COEP headers. Serve the service worker with `Cache-Control: no-cache`. HTTPS is required (all hosts above provide it).

### Device testing (after each phase)
- **Phone browser** (iOS Safari and Android Chrome):
  - Layout at phone width and safe areas.
  - Data persists after reload.
  - Barcode scan with the camera.
  - Rest timer while the screen stays on and when switching apps.
  - Wake lock keeps the screen on during a workout.
- **Installed PWA** (Add to Home Screen on iOS and Android):
  - Icon, splash and theme colour (the toolbar follows the colour scheme).
  - Standalone mode with no browser chrome.
  - Opens offline.
  - Data is kept between launches and is separate from the browser tab where the platform separates it.
  - Notification permission flow and rest-timer alerts.
  - Kill test: log a set, immediately swipe the app away in the app switcher, reopen, and confirm the set is there. Repeat while typing in a set.
  - Android: vibration when rest ends in the foreground.
- **Desktop browser** (Chrome, Safari, Firefox):
  - Centred column layout.
  - Full keyboard flow in set logging (Tab / Enter / Escape).
  - Delete icon on hover and focus, and the row menu.
  - Tab-title countdown when notifications are denied.
  - Rest-end tone when enabled in Settings, and silence when it's off.
  - Exercise photo: add one, check it replaces the thumbnail, then confirm it survives export → reset → import.
  - A second tab shows "open in another tab".
  - JSON export and import round-trip.
