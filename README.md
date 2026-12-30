# Fuel nutrition tracker

Food and nutrition tracker with barcode scanning, custom foods and meals, macro and micronutrient tracking, personalized daily goals, a training plan with races, recovery estimates and workout food prep, accounts with sync, and (later) a grocery list sent to a store's cart.
One Expo app (web, iOS, Android) plus a small Node server for accounts, sync, billing and food lookups.

## Layout
- `app/`: Expo SDK 58 app. Pure logic lives in `app/src/core`, state in `app/src/store`, screens in `app/src/app`, shared UI in `app/src/ui`.
- `server/`: Node 22 server (food search and barcodes, accounts, sync, consent log, Stripe billing, password reset).
- `e2e/`: browser regression tests (Playwright) against the real server code with fake food databases.
- `docs/`: `STATUS.md` (what is built), `VALIDATION.md` (what was checked and what was not), `DEMO.md` (run it on a phone).

## Run it
    cd server && npm install && npm run dev      # optional .env: copy .env.example
    cd app && npm install && npx expo start      # set EXPO_PUBLIC_API_URL to the server address when testing on a phone

See `docs/DEMO.md` for the iPhone steps.

## Checks (from `app/`)
    npx vitest run        # unit tests
    npx tsc --noEmit      # type check
    npx eslint src        # lint
Server tests: `cd server && npx vitest run`. Browser tests: see `e2e/`.

## Known limits
- This is a development project, not a released app.
- Native builds need your own app and App Group ids in place of `com.example.fuel` and `group.com.example.fuel`.
- The nutrition tables and sports-nutrition ranges have not been checked against their sources.
- The privacy policy is a draft and has not had legal review.
- Real payments and email delivery have not been tested.
