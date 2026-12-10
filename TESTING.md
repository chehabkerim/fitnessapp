# Testing Plus Ultra on your phone

## Before you start

1. `npm run build:web`, then deploy `dist/` (for example `npx eas-cli@latest deploy`), or serve it on your network over HTTPS.
2. Open the site in **iOS Safari** and **Android Chrome**. Later, repeat the checks as an installed app (Share → Add to Home Screen on iOS, Install app on Android).
3. The app is always dark. Try it once with your phone in light mode too: nothing should change.

Compare what you see with `design/plus-ultra/reference/` (the approved screens) and `design/plus-ultra/built/` (the same screens rendered from this build, in every scheme).

## Stage 1: design system, colour schemes and screens

### Brand
- [ ] The installed app's icon is the purple square with the white "U" and green "LTRA". It's the same whichever scheme you pick.
- [ ] While the app opens you briefly see the "PLUS ULTRA" wordmark. Settings → About shows it too, with "LTRA" in your scheme's colour.
- [ ] Purple appears nowhere else in the app: buttons, banners and highlights all use the scheme colour.

### Train tab
- [ ] The bottom tabs are Home, Train, Food, History and Progress, in a floating rounded bar, with the active one in the scheme colour. The app opens on Home.
- [ ] The date line shows today, and "N THIS WEEK" updates after you finish a workout.
- [ ] With a workout in progress, a Resume card sits at the top.
- [ ] Without a weekly schedule, the Up next card shows the template you did least recently, with a full-width START WORKOUT button filled in the scheme colour. The other template has an outlined START.
- [ ] The two stat cards (kg lifted this week, sets this week) change after a workout.

### Active workout (focus mode)
- [ ] One exercise at a time. Swipe left and right to move between exercises; the dashes at the top also jump when tapped.
- [ ] "Exercise 1 of 5" opens the All exercises sheet: jump, reorder, remove, add, notes, discard workout.
- [ ] Tap the big weight number: the in-app keypad opens and the system keyboard doesn't.
  - [ ] Type fast (e.g. 2, 7, ., 5): no key is lost.
  - [ ] The ± chips change the value by the right step (kg: 2.5 / 5; lb: 5 / 10; reps: 1).
  - [ ] "Reps →" switches field; DONE (filled) closes it.
- [ ] "Previous" copies last session's values into the set.
- [ ] Complete set (the big filled button at the bottom): a strong buzz (Android; iPhone web can't vibrate), a spring on the tick, and the rest panel replaces the button.
- [ ] Rest panel: −15s / +15s / Skip work, and the bar drains. "Next: set N · …" names the set you're about to do.
- [ ] After an exercise's last set, the next exercise appears on its own once rest ends (or when you Skip).
- [ ] Beat your best weight: the PLUS ULTRA banner slides in, filled in the scheme colour with dark (or, for dark accents, white) text, and the set row gets a PR tag.
- [ ] Tap a done set's tick to un-complete it. The ⋯ button opens the warm-up toggle and delete.
- [ ] Minimise (chevron, top left): the workout bar appears above the tabs; tap it to come back.
- [ ] Finish: the "Workout complete" screen shows duration, volume, sets and the PLUS ULTRA records card, then an outlined SAVE AS TEMPLATE and a filled DONE.

### History, Exercises, Settings
- [ ] History shows the month calendar, then groups workouts by week. Repeat starts a new workout with the same exercises. Tapping a card opens its detail.
- [ ] Exercises lists the exercises under Back & Chest, Arms and My exercises. "Edit template" edits a template; "New template" and "New exercise" create them.
- [ ] Exercise detail shows the muscle figure in the scheme colour, the cues and "Add your own photo".

### Colour schemes (Settings → Appearance)
- [ ] Four cards in a 3-column grid: Neon, Volt, Mono, Coral. Each previews its background, a card with an accent dot and bar, and an accent button. Ultraviolet isn't there yet (it unlocks in stage 3).
- [ ] The selected card has a thick border in its colour, a check and "SELECTED". Below the grid: "Plus Ultra is dark by design, so your colour always pops."
- [ ] Tapping a card recolours the whole app at once, with no reload.
- [ ] **Switch schemes mid-workout:** start a workout, log a set, minimise, change the scheme, resume. Everything (ticks, NOW outline, keypad, rest bar, banner) follows the new colour and the logged set is still there.
- [ ] In every scheme, all text is easy to read, including small accent text like "SET 2 OF 3", NOW and "+ Add set". Mono uses white highlights with dark text on the buttons.
- [ ] The browser toolbar or installed app's status bar follows the scheme's background.
- [ ] The scheme survives a reload and is included in Settings → Data export and import.
- [ ] With VoiceOver or TalkBack, the cards read as "Volt colour scheme, selected" and so on.

## Stage 2: badges

- [ ] **Existing log:** the first time you open this version, Train shows "You've already earned N badges" once. "See your badges" opens the case; the × dismisses it for good.
- [ ] **New user:** with no workouts, Train's Next badge card shows First Rep, and the badge case says to finish your first workout.
- [ ] **Earn a badge:** finish a workout. Below the PLUS ULTRA records, "BADGES EARNED" reveals each new badge one after another, each with a shine across the emblem (and a buzz on Android). Revisiting that summary later shows them without the animation.
- [ ] Nothing is awarded mid-set: completing sets never shows a badge; only finishing does.
- [ ] Badge case (Train's Next badge card, History → Badges, or "See all badges" on Workout complete): "N / 26 EARNED", grouped by category, earned first, locked ones with a progress bar like "37 / 50".
- [ ] Badge detail: the large emblem inside a ring, "BRONZE · TIER I", what you've done ("12 workouts finished · Earned 3 Oct"), the bar to the next badge ("3 more workouts to Quarter Century"), the category ladder (tap to switch), and the workout that earned it (tap to open).
- [ ] Emblems look sharp both small (list) and large (detail): bronze, silver, gold and diamond rims, stars, and the grey locked style.
- [ ] Early Riser / Night Shift count by the time you finish (before 08:00 / from 21:00).
- [ ] No Set Left Behind: finish a template workout with every planned set ticked. Skipping a set (finish and discard it) doesn't count.
- [ ] Delete the workout that earned a badge: the badge stays. Settings → Data → Reset all data removes all badges.
- [ ] Export → reset → import: your badges come back.
- [ ] With VoiceOver or TalkBack, emblems read like "Ten Down badge, bronze, locked, 3 of 10 workouts". With Reduce Motion on, there's no shine.

## Progress (workouts)

- [ ] **Empty:** on a fresh install, the Progress tab (the last tab) says "Log your first workout to see progress here."
- [ ] **Import your gym log:** Settings → About, tap the version line five times. A Developer card appears. "Import gym log (JSON)" → pick `gym-log-2026.json`. It reports the sessions and sets imported, exercises added and names kept as their own exercises. Run it again: "Nothing new to import", nothing doubled in History.
- [ ] **Header and tiles:** about 211 sessions and 106 PRs this year; the biggest jump named. Tiles: Sessions, PRs, Completion %, Lifts up 50%+ of N.
- [ ] **Lift progression:** Preacher Curl starts at 24 and peaks at 66.3 kg (+176%); Lat Pulldown 52 → 81.3 kg. The best point is marked; tap or drag on the chart to read any session (weight × reps, date). Muscle-group tabs switch the lift pills.
- [ ] **Setup changes:** a lift whose weight jumped more than 40% in one session (e.g. flat press 26 → 40 kg) shows a broken line and a note; its gain counts from the jump.
- [ ] **Assisted lifts:** less assistance counts as progress (the gain is how much the assistance came down).
- [ ] **Bars and table:** strength gain bars sorted by gain with the % at each bar end; sessions and PRs per month (tap a column); every lift in the table, with Last in the accent colour when it's below your best.
- [ ] **Live:** finish a workout with a heavier set than ever. The PLUS ULTRA banner fires on the set, and Progress shows one more session and PR and the new best straight away.
- [ ] **New PR rule everywhere:** a set is a PR only when it beats your best weight, or matches it with more reps. The first session of a lift (and the first after a 40% jump) never shows a PR. History rows count the same PRs.
- [ ] Imported sessions show in History without a duration ("Imported" on the detail screen); planned-but-skipped exercises show their sets unticked.
- [ ] Switch colour scheme: charts, pills and the underline follow the accent. Units → lb: all Progress weights convert.
- [ ] Desktop: the gym log check prints the per-lift numbers: put `gym-log-2026.json` in the repo root and run `npm run gymlog:check`.

## Food log

- [ ] **Tabs:** Home, Train, Food, History, Progress, in a floating bar. The exercise library opens from Train ("Exercise library") and its back arrow returns to Train.
- [ ] **Empty day:** Food shows 0 kcal and "Nothing logged yet today." No targets or "remaining" anywhere.
- [ ] **Search:** Add food → type a product name and press Enter (or "Search Open Food Facts"). Results show brand and kcal per 100 g / per serving. Pick one: the amount screen shows live calories and macros; switch Servings ↔ Grams and the amount converts.
- [ ] **Barcode:** Add food → Scan barcode → allow the camera → point it at a product. It opens the product straight away. Try one Open Food Facts doesn't know: "Not in Open Food Facts" → Create this food, with the barcode filled in. Scan it again later: it's found instantly, even offline.
- [ ] **iPhone Safari / installed app:** scanning works there too (it uses the app's own barcode decoder). Desktop without a camera: type the barcode instead.
- [ ] **Your own food:** New food → name, per 100 g / 100 ml / serving, calories and macros from the label, optional serving size. It appears under My foods.
- [ ] **Quick add:** calories (macros optional) without a food.
- [ ] **Edit / delete:** tap an entry to change the amount or meal, or delete it. Editing or deleting a food doesn't change what you already logged.
- [ ] **Favourites and recents:** toggle Favourite on a food; recents fill as you log.
- [ ] **Copy yesterday:** on an empty meal, "Copy yesterday" appears when yesterday had that meal.
- [ ] **Offline:** with no signal, searching says "No connection. Your saved foods still work offline." and your saved foods, recents and favourites still work.
- [ ] **Backup:** Export → Reset → Import brings the food log back.

## Home and body weight

- [ ] **Home** opens first: the date, HOME and your photo or initials (top right, opens Profile). Below: the streak bar, today's workout (Planned today / Up next with Start workout, or Done for today / Rest day with the next planned day), a Weight tile, a Food today tile and This week.
- [ ] **Day streak:** seven circles for this week (M T W T F S S) with a flame on every day you logged something: a filled circle with a dark flame where you trained, a ringed flame where you only logged food or your weight. Today is ringed in your colour until you log. The flame on the right counts days in a row with anything logged (grey 0 on a fresh install). The line under it: "Log a workout, food or your weight today to start a streak." → after a weigh-in "Logged today. Your streak has started." → next day "… to make it 2 days."
- [ ] **Rest days keep it** when you weigh in or log a meal. A day with nothing logged ends it, but only once that day is over. Tapping the bar opens the History calendar.
- [ ] **This week** (below the tiles): "N days trained", Mo–Su with ticks for training days and today boxed; a day opens its day screen.
- [ ] **Start from Home:** Start workout opens the workout, like Train. With a workout running, Home shows Resume workout instead.
- [ ] **Log this morning's weight:** on Home tap Log weight (Log today once you have weigh-ins). On a phone a number pad opens with your last weight filled in; use ±0.1 / ±0.5 or type it, then Save weight. The Weight tile shows it with the 7-day change, and the Log button goes away until tomorrow.
- [ ] **Typo check:** try 7.8 kg: it asks for a weight between 20 and 400 kg. Commas work (78,4).
- [ ] **Forgot yesterday?** In the sheet pick Yesterday. Logging a day that already has a weigh-in says "Saving replaces it."
- [ ] **Weight screen** (tap the Weight tile, or Body weight on Progress or Profile): last weigh-in, 7-day average, 7- and 30-day change, the chart (grey dots = weigh-ins, line = 7-day average; tap it to read a day), 1M / 3M / 6M / 1Y / All, Change / Lowest / Highest, and the list. Tap a weigh-in to edit or delete it.
- [ ] **Units:** switch to lb in Settings: every weight shows in lb to 0.1 (78.4 kg = 172.8 lb).
- [ ] **Everywhere it shows:** History → a day you weighed in shows "Weight 78.4 kg". Export → Reset → Import brings the weigh-ins back; so does a Drive restore.
- [ ] **Food tile:** with nothing logged it says "Nothing logged yet" with Add food; after logging, it shows kcal and P / C / F grams.

## Profile

- [ ] **Profile** (tap your photo or initials at the top of Home; Back returns to Home): shows "Add your name", "Training since …" (or a nudge before your first workout), a Badges tile with your latest badge and "N / 26", a Days trained tile, and rows for Personal records, Body weight, Weekly schedule, Exercise library and Google Drive backup. Each opens its screen.
- [ ] **Edit:** tap Edit (or the avatar): type your name, then **Choose from library** (your camera roll) or **Take a photo**, Save. The name and photo show at once; with no photo your initials show in the ring. Remove photo goes back to initials.
- [ ] **Settings** opens from the gear at the top right. Home stays lit in the tab bar, and Back returns to Profile. Everything that was in Settings is there.
- [ ] **Backups:** your name and photo come back after Export → Reset → Import, and after a Google Drive restore.
- [ ] **Looks:** cards have no outline, the tab bar floats as a rounded pill, and Train's links are a list (Weekly schedule, Exercise library, Start an empty workout).

## Schedule and calendar

- [ ] **Build your week:** Train → Weekly schedule. Add a template to the days you train (Add → pick one; a day can have more than one). Empty days say "Rest day". The count at the top updates ("3 training days · 4 rest"). Remove one with ×. Today's card has an accent border.
- [ ] **Train follows it:** on a planned day, Train's big card says "Planned today" with that template. Finish it: "Done for today · Next: …". On a rest day: "Rest day · Next: Arms, tomorrow." Every template can still be started from the list below.
- [ ] **Calendar:** History opens with three tiles (This week "N of M planned", This month, Total days trained), then this month's calendar. Days you trained have a tick; planned days you skipped have a small ring; future planned days have a dot; today is boxed. "Schedule ✎" on the calendar opens the weekly schedule, and Back returns to History. Previous / next month work; tap the month name to come back.
- [ ] **No punishment:** days before you made the schedule are never "missed"; a workout on an unplanned day still counts as trained; today isn't missed until it's over.
- [ ] **Change the plan:** edit the schedule; past days keep the plan they had (an old missed day stays missed), and from today on the new plan applies.
- [ ] **Day screen:** tap a day. It says Trained / Missed / Planned / Rest day, lists that day's workouts (tap to open, Repeat) and its food with totals and meals. ← / → step through days. "Open in Food" opens the Food tab on that date.
- [ ] **Deleting a template** takes it off the schedule from today; past days still show its name.
- [ ] **Backup:** Export → Reset → Import (or Google Drive restore) brings the schedule back.

## App icon per colour scheme

- [ ] In the browser, pick a scheme (Settings → Appearance), then Add to Home Screen: the home-screen icon is that scheme's (e.g. BakuDeku: green "U", orange "LTRA" on black). The browser tab icon follows the scheme straight away.
- [ ] To change the installed icon: back up to Google Drive, remove the app from the home screen (on iPhone that deletes its data), open the site in the browser, pick the scheme, Add to Home Screen again, then sign in and Restore backup.
- [ ] Android: Chrome may later offer to update the installed app's icon after you change scheme.

## Google Drive backup (web)

Your Google account must be a test user in Google Cloud (Google Auth Platform → Audience), and your site's address must be in the web client's Authorized JavaScript origins. Expect a "Google hasn't verified this app" screen: tap Continue.

One-time setup for automatic backups: in Google Cloud (Google Auth Platform → Clients → Plus Ultra web) add a client secret and copy it; in Vercel (your project → Settings → Environment Variables) add `GOOGLE_CLIENT_SECRET` with that value for Production (and Preview if you use it), then redeploy. Never paste it anywhere else.

- [ ] **Sign in:** Settings → Google Drive backup → Sign in with Google. Google's window asks for the account and permission ("See, create and delete its own configuration data in your Google Drive"). Afterwards: "Signed in as …" and "Not backed up yet."
- [ ] **Back up now:** "Backed up to Google Drive." and "Last backup just now."
- [ ] **Turn on automatic backups** (once the client secret is in Vercel, see below): Settings → Google Drive backup shows "Turn on automatic backups". Tap it, confirm in Google's window: "Automatic backups are on." (Signing in fresh turns them on straight away.)
- [ ] **Automatic:** log a food or finish a workout, wait half a minute: "Last backup" updates. Try again the next day, without tapping anything: it still backs up by itself.
- [ ] **Catch-up:** log something and close the app at once. Open it again: within a few seconds "Last backup just now".
- [ ] **Paused:** while the Google app is in "Testing", Google ends the automatic access after 7 days. Settings then says "Automatic backups are paused…"; tap Back up now (or Turn on automatic backups) and confirm.
- [ ] **New device / other browser:** sign in with the same account → "Backup found" → Restore backup → your workouts, food log and photos appear.
- [ ] **Restore** on the same device replaces the data with the backup (confirm first).
- [ ] **Delete backup** removes it from Drive (Google Drive → Settings → Manage apps → Plus Ultra shows no hidden data); your data stays on the device.
- [ ] **Sign out:** backups stop; data stays. Signing in again offers the backup if there is one.
- [ ] **Offline:** Back up now says "No connection…"; nothing is lost.

## Still required from earlier phases

- [ ] Kill test: log a set, immediately swipe the app away in the app switcher, reopen: the set is there. Repeat while typing in a set with the keypad.
- [ ] Log a set and immediately pull to refresh (or close the tab and reopen it): the set is still there.
- [ ] Data persists after reload and between launches of the installed app.
- [ ] The screen stays on during a workout (wake lock).
- [ ] Rest timer while the screen stays on, and when switching apps (installed app: notification; otherwise the tab-title countdown).
- [ ] Android: vibration when rest ends in the foreground.
- [ ] Opens offline once installed.

## Desktop (Chrome, Safari, Firefox)

- [ ] The centred column is at most 560px wide.
- [ ] Keyboard: type in the weight box, Tab → reps, Tab → Complete set, Enter completes the set and moves to the next set's weight. Escape closes sheets. ← / → move between exercises (when you're not typing in a box).
- [ ] Hovering a set row shows the delete icon.
- [ ] A second tab shows "open in another tab".
- [ ] Settings → Data: export → reset → import restores everything, including exercise photos.
