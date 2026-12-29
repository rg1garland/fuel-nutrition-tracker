# Validation report

Run on 2026-11-13 against the exact files in `fuel-nutrition-tracker-files.zip`: unzipped into a clean folder, dependencies installed from the lock files (`npm ci`), then every check below. Code commit: f69c5c2.

## Passed
| Check | Result |
|---|---|
| App: clean install (`npm ci`) | 705 packages, no errors |
| Server: clean install | 44 packages, no errors |
| App: type check (`tsc --noEmit`) | clean |
| App: lint (`eslint src`) | clean |
| Server: type check | clean |
| App: unit tests | 98 passed (14 files) |
| Server: tests | 40 passed (3 files) |
| Web build (`expo export -p web`) | succeeds |
| Browser: smoke (log food, search, scan fallbacks, custom foods, meals) | 21 of 21 |
| Browser: accounts (sign-up, sync to second device, reset, export, delete) | 15 of 15 |
| Browser: report and workout import | 12 of 12 |
| Browser: weekly plan | 11 of 11 |
| Browser: races, recovery, workout food | 18 of 18 |
| Browser: training goals by plan (Free, Pro, Athlete) | 3 of 3 each |
| Secrets scan (Stripe, AWS, GitHub token patterns) | none found |
| Server dependency audit (production) | 0 vulnerabilities |
| expo-doctor | 18 of 20 checks; the other 2 could not reach Expo's servers from this workspace (network), so they are untested, not failed |

Browser tests run the real server code with fake USDA and Open Food Facts responses, a recording mailer and a test-only endpoint that grants a plan. They run the web build in Chromium at phone width.

## Findings to know about
1. **App dependency audit: 1 package group with known issues** (`@xmldom/xmldom`, `deepmerge`, `glob`), all inside `@bacons/apple-targets`, the build-time tool for the iOS widget. It runs on a developer machine when generating the iOS project, not inside the shipped app. Low risk, but re-check for a newer version of that package before release. `npm audit fix` reports no fix for the glob part.
2. **The server uses `node:sqlite`, which Node still marks experimental** (warning on start). It works on Node 22. Plan a move to a regular database before real traffic.
3. **Placeholder ids** `com.example.fuel` and `group.com.example.fuel` must be replaced (`docs/DEMO.md` lists the files).

## Not validated (cannot be done in this workspace)
- Any iPhone or Android run, including Expo Go.
- Camera barcode scanning.
- The iOS widget: the Swift code has never been compiled.
- Live USDA and Open Food Facts data (tests use stand-ins).
- Real Stripe payments and webhooks, real email delivery.
- Real Garmin `.fit` files (tests use synthetic files).
- NIH intake tables and sports-nutrition ranges against their sources (written from memory).
- The privacy policy has not been reviewed by a lawyer.
- Accessibility with a screen reader, and large text sizes.
- Load, security testing and penetration testing.

## How to repeat
    cd app && npm ci && npx tsc --noEmit && npx eslint src && npx vitest run
    cd server && npm ci && npx tsc --noEmit && npx vitest run
    cd app && npx expo export -p web --output-dir ../e2e/dist-web
    cd e2e && npm ci && npx --prefix ../server tsx servers.ts dist-web   # leave running
    node smoke.mjs; node accounts.mjs; node report.mjs; node plan.mjs; node races.mjs; node training.mjs athlete; node grocery.mjs
Restart the server between browser suites: it limits sign-in attempts to 10 per 15 minutes.
