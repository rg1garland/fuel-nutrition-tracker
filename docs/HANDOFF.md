# Handoff for a new chat

Repo state is in git (also saved as `fuel-nutrition-tracker.bundle` in the shared outputs folder). Start by reading `docs/STATUS.md`, then `docs/decisions.md`.

Key facts
- App: Expo SDK 58, Expo Router, zustand store persisted to AsyncStorage (`fuel-data-v1`). Pure logic in `app/src/core`.
- Server: Node 22, web-standard handler in `server/src/app.ts`; foods in `server/src/foods.ts`.
- Expo's installer cannot reach its directory service here, so install Expo packages with `npm install <pkg>@~58.0.x`.
- Chromium for browser checks is under `/opt/pw-browsers`; `e2e/lib.mjs` finds it.
- GitHub is not linked yet. Target repo: https://github.com/rg1garland/fuel-nutrition-tracker (empty, private). Push with `git bundle` contents once linked.
- Next: stage 3 (accounts, sync, consent, billing, password reset). The old design is described in `docs/decisions.md` and the plan doc (Claude Docs "Nutrition Tracker Plan").
