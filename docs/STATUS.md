# Rebuild status

| Stage | Contents | State |
|---|---|---|
| 1 | Nutrient list, daily totals, plans, priority nutrients, personalized daily values and targets, store, palettes | Done, 33 unit tests |
| 2 | Food lookup server (USDA, Open Food Facts), app screens (Today, Add food, Meals, Settings, food detail, custom food, scanner), light/dark theme | Done. 14 server tests, 36 app tests, 21 browser checks against fake food databases |
| 3 | Accounts, sync, consent, billing, password reset | Built. Real Stripe and email not tested |
| 4 | Daily report, training import (FIT/TCX), iOS widget | Built. The widget has never been compiled |
| 5 | Priority-nutrient, profile and theme-free settings sync across devices | Built |

## Not yet tried
- Live USDA and Open Food Facts data (needs `USDA_API_KEY` on the server).
- The camera scanner (needs a real device or a webcam).
- Any native build (iOS or Android).

## New since the original build
- Personalized daily values (`app/src/core/dailyValues.ts`). The vitamin and mineral intake tables are based on the NIH Office of Dietary Supplements tables but have not yet been checked against them.
- After logging a food the app returns to Today (it used to return to the previous screen).

## Running it
    cd server && npm install && npx vitest run
    cd app && npm install && npx vitest run && npx tsc --noEmit && npx eslint src
    # browser checks (needs Chromium):
    cd app && EXPO_PUBLIC_API_URL=http://localhost:8787 npx expo export -p web --output-dir ../e2e/dist-web
    cd e2e && npm install && npx --prefix ../server tsx servers.ts dist-web &   # fake food databases on 8787, app on 5173
    node smoke.mjs


## Stage 3 (accounts, sync, consent, billing)
Built: server accounts, sessions, consent log (ai_report, health_data_sync), snapshot sync, Stripe webhook, password reset;
app sync engine (three-way merge with persisted base), sign-up/sign-in/forgot/reset/export/delete screens, consent and plan cards,
draft privacy page (`core/privacyPolicy.ts`, needs legal review), auto sync on start, change and foreground.
Tests: app 53, server 40, browser `e2e/smoke.mjs` 21 and `e2e/accounts.mjs` 15 (uses a mock mailer; the server rate-limits auth to 10 per 15 min, so restart `servers.ts` between runs).
Not verified: real Stripe checkout, real email, native secure storage, live USDA/OFF data, NIH intake tables (not yet checked against the source).


## Stage 4 (report, training import, widget)
Built: rules-based daily report (`core/report.ts`, wellness wording, no AI), Report tab with day navigation, .fit/.tcx import (`core/workouts.ts`; Pro and Athlete; only summaries kept; duplicates skipped by stable id; workouts sync across devices),
iOS widget target (`app/targets/widget`, `src/lib/widgetSync.ts`, `src/core/widget.ts`).
Tests: app 63, browser report.mjs 12 (accounts 15, smoke 21 still pass).
Not verified: the widget Swift and App Group (never compiled; needs a Mac and the real bundle id), FIT parsing against real watch files (tested on synthetic files only), file picker on native.
Not built: AI-written report (needs the Anthropic key and the ai_report consent path on the server), training-aware targets (Athlete), Garmin API.


## Training-aware targets (Athlete)
`core/trainingTargets.ts`: adds 50% of the day's reported workout calories to that day's calorie goal (cap +1000 kcal), split 75% carbs and 25% fat; protein unchanged; workouts without a calorie figure add nothing. Free and Pro are unchanged.
Used on Today, Report and the widget via `lib/dayTargets.ts`. The 50% share is a judgment call (watch calorie estimates run high) and should be reviewed. Not yet a user setting.
Tests: app 67, `e2e/training.mjs <free|pro|athlete>` 3 each (also writes screenshots to `e2e/shots`).


## Weekly training plan (code only, no LLM)
`core/trainingPlan.ts`: recurring weekly sessions (weekday, sport, minutes, easy/moderate/hard), MET-based kcal estimate (70 kg if no profile weight),
planned-vs-actual per day (rest/upcoming/done/partial/missed/extra, 90% of planned minutes counts as done), week summary, fixed-template explanations.
Athlete goals use the planned estimate for today and later until a real workout is imported, then the real calories; past days with no workout add nothing.
UI: "Training plan" card on Report (Pro and Athlete), `/plan` editor. Plan syncs across devices.
Also fixed: auto-sync did not fire on workout changes; it now watches every synced field.
Tests: app 77; browser `e2e/plan.mjs` 11.
Later option: an LLM could write explanations or propose plan changes validated by this code; not built, costs money per call.


## Races, next block, recovery, workout food (Train tab)
New Train tab. Report is now only the daily summary.

**Tab bar:** the Add button is a raised orange "+" in the centre of the tab bar (Today, Report, +, Train, Settings), labelled with the selected meal, and works from every tab. The viewed day, selected meal and unlock state live in `lib/dayView.ts` (memory only). Tab icons are drawn with Views in one stroke style (`ui/TabIcons.tsx`); Settings is three sliders. `(tabs)/create.tsx` is an empty placeholder route for the button.

**Brand colors:** slate #394444 and orange #F19011 (`ui/palette.ts`). Slate is the top and bottom bars, headings and links; orange is the main buttons, selected chips and calorie bar. Orange text on white fails contrast, so orange is only used as a fill with dark text, and dark mode uses a lighter orange for text. The iOS widget keeps its own placeholder colors.

**Merged Today screen (second phone-test round):** Today, Add food and Meals are one screen. Four tabs now (Today, Report, Train, Settings). Today shows Breakfast, Lunch, Dinner and Snacks as stacked rows, a day switcher, and one "Add food to <meal>" button that targets the meal tapped last. The Add screen (`app/add.tsx`, a stack screen) holds search, barcode, scan, saved meals, favorites, recent, custom food and the connection check, and carries the chosen meal and day through to the food screen. Past days are locked (view only) with an "Unlock this day" button; unlocking lasts until you change day. Future days are editable. e2e: `today.mjs` (14 checks); `lib.mjs` `tab('Add food')` now means Today then the Add button.

**Phone-test round (first run on a real iPhone):** Train is open to every plan (planning, races, recovery, fuel prep, and logging a workout by hand). Only .fit/.tcx file import (Pro) and training-aware calorie goals (Athlete) stay paid. Units: US by default (lb, in, oz, mi) with a Settings switch to metric; stored data is always metric (`core/units.ts`, `lib/units.ts`, device-only setting). Scanner has a Back button and a barcode box. Number pads get a Done bar. Logged food moves between meals from Today (tap-to-move, not drag). Add food has a "Check food database connection" button; the server `/health` also reports whether a USDA key is set. e2e: `free.mjs` (14 checks) added; the suites default to metric through `lib.mjs`.
- Races (`core/races.ts`, `/race` editor): name, date, sport, optional goal time in minutes. Phases by days out: base, build, peak, taper (8-14 days), race week, race day, recovery. Generic starting points, not a coach's plan. Taper and race week trim planned sessions (75% and 50%).
- Next up (`core/upNext.ts`): the next sessions with race-phase scaling, week progress.
- Recovery (`core/recovery.ts`): estimate from imported workouts (effort inferred from calories per kg per hour), plus a daily "how do you feel" check-in. `DeviceSignals` (sleep, resting HR, HRV) is a stub for a future watch connection; nothing feeds it yet. Warns when the next non-easy session likely lands before recovery.
- Workout food (`core/fuelPrep.ts`): before/during/after carbs, protein and day-before loading scaled by body weight; race-day carb plan. Ranges are general sports-nutrition guidance, not yet checked against sources; a sports dietitian must review them before launch (like the NIH tables).
- Goal tracking (`core/raceProgress.ts`): consistency vs plan since the first workout, longest recent session vs goal time, weekly average.
- Races and check-ins sync across devices.
Tests: app 98; browser races.mjs 18, plan 11, training 3x3, report 12, accounts 15, smoke 21.
Not done: Garmin/watch connection, carb-loading adjustments to daily goals, distance-based goals, race-specific taper lengths, date picker (date is typed YYYY-MM-DD or a shortcut chip).

**Update 5: Today redesigned after the Cronometer diary layout (phone-test round 4).** Today now opens with an energy summary card: three rings (Consumed, Expended, Remaining) and a pager to a second page of macro rings (protein, carbs, fat). Expended is split into Resting, Daily activity, Exercise and Digestion (`core/energy.ts`, rough estimate from the profile, the day's workouts and what was eaten; needs a profile, otherwise it asks for details). Remaining is the day's goal minus what was eaten and turns to "Over" in red past the goal. Meals are collapsible rows with a + on each (sets the meal and opens Add); empty meals start collapsed, meals with food start open. Rings use `react-native-svg` (bundled with Expo Go; run `npm install` in `app`). The Add screen route was renamed `/add` to `/add-food`: in the current dependency set, pushing `/add` from the tab bar bounced straight back to Today on the web build, and the rename fixes it. Not built yet: Water, the Crafts page (custom foods, meals, recipes), and the second/third "Target" toggle from the reference. Tests: app 113, server 40, all browser suites pass (today 23).

**Update 7: search results open on their own screen.** Pressing Search on Add now opens a "Search results" screen (`search-results.tsx`) that says what was searched, shows "Searching…" and then "N foods found" with the list, so it is obvious the search ran. Back returns to Add. The inline Results card on Add was removed. Browser suites pass (smoke 22); the races suite has one time-of-day failure when run just after midnight (its "workout an hour ago" lands on yesterday), not related to this change.
