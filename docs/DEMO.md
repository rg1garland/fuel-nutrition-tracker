# Get Fuel on GitHub and on an iPhone

## Part 1: GitHub

Repo: https://github.com/rg1garland/fuel-nutrition-tracker (private, empty).

### Route A: push from your computer (works today)
1. Download `fuel-nutrition-tracker.bundle` from the chat.
2. In a terminal (Git installed):
   ```
   git clone fuel-nutrition-tracker.bundle fuel-nutrition-tracker
   cd fuel-nutrition-tracker
   git remote set-url origin https://github.com/rg1garland/fuel-nutrition-tracker.git
   git push -u origin main
   ```
3. Sign in when asked. GitHub no longer accepts account passwords for this: use GitHub Desktop, `gh auth login`, or a personal access token (GitHub > Settings > Developer settings > Fine-grained tokens, access to this repo only, "Contents: read and write").
4. Check the repo page shows the files. `.env` files are ignored by git, so no keys are uploaded.

### Route B: Claude pushes it
1. claude.ai > Settings > Connectors > connect GitHub and allow `fuel-nutrition-tracker`.
2. Tell Claude. It adds the repo with push access and pushes.

## Part 2: Demo on an iPhone

You need a computer (Mac or Windows) with Node 22 and the iPhone on the same Wi-Fi.

### Step 1: start the server
```
cd server
npm install
cp .env.example .env     # optional: put a free USDA key in USDA_API_KEY (api.data.gov/signup)
npm run dev
```
Without a USDA key, barcode scans still work (Open Food Facts) but everyday-food search is off.
The server listens on port **8790** by default.

#### Windows PowerShell
From the repository root, start the server in its own PowerShell window:
```powershell
Set-Location .\server
$env:USDA_API_KEY = "YOUR_USDA_API_KEY"
$env:PORT = "8790"
npm run dev
```
Replace the placeholder with your free key from api.data.gov/signup. The key stays in this terminal session; do not put it in source control.

In a PowerShell window running as Administrator, allow the server through Windows Firewall:
```powershell
New-NetFirewallRule -DisplayName "Fuel Nutrition Tracker API 8790" -Direction Inbound -Protocol TCP -LocalPort 8790 -Action Allow -Profile Private
```

### Step 2: find your computer's address
Mac: System Settings > Wi-Fi > Details, or `ipconfig getifaddr en0`. Windows: `ipconfig`, the IPv4 address. Example: 192.168.1.20.
A phone cannot use `localhost`; that means the phone itself.

### Step 3: start the app
```
cd app
npm install
EXPO_PUBLIC_API_URL=http://192.168.1.20:8790 npx expo start
```
(Windows PowerShell, from the repository root, in a second non-admin window):
```powershell
$env:EXPO_PUBLIC_API_URL = "http://192.168.1.20:8790"
Set-Location .\app
npx expo start
```
Replace `192.168.1.20` with the computer's IPv4 address from `ipconfig`. The phone and PC must be on the same Wi-Fi.

### Step 3b: Expo account (free)
Recent Expo Go versions need a free account at expo.dev on both sides, the same one. Sign in on the iPhone in Expo Go (Profile tab), and on the computer with `npx expo login`. If the account has no password (made with Google, Apple or GitHub), create an access token at expo.dev > Account settings > Access tokens and set `$env:EXPO_TOKEN="<token>"` (quotes required) in the same PowerShell window before `npx expo start`. Never commit or share the token.

### Step 4: open it on the iPhone
1. Install **Expo Go** from the App Store.
2. Scan the QR code in the terminal with the iPhone Camera app and tap the banner.
3. If Expo Go says the project needs a different SDK version, the App Store version of Expo Go and this project (SDK 58) do not match. Use the development build route below.

What works in Expo Go: logging, search, barcode scan (camera), goals, report, training plan, file import, accounts and sync against your computer's server.
What does not: the home-screen widget (needs a development build), real payments, password-reset emails (the link is printed in the server window instead).

### Step 3b: development build (needed for the widget, or if Expo Go will not open it)
Needs an Apple Developer Program membership (paid, yearly) and a free Expo account.
1. Replace the placeholder ids `com.example.fuel` and `group.com.example.fuel` in `app/app.json`, `app/targets/widget/expo-target.config.js`, `app/src/lib/widgetSync.ts` and `app/targets/widget/FuelWidget.swift` with your own (for example `com.rg1garland.fuel`).
2. ```
   npx eas-cli@latest login
   npx eas-cli@latest build:configure
   npx eas-cli@latest device:create      # registers your iPhone
   npx eas-cli@latest build --profile development --platform ios
   ```
3. Install from the link EAS gives you on the iPhone, then run `npx expo start --dev-client`.
4. Add the widget from the Home Screen (long-press > + > Fuel). It has never been compiled, so expect to fix things.

### Before real users
Host the server somewhere public with HTTPS, set `EXPO_PUBLIC_API_URL` to it, and use TestFlight for testers.
