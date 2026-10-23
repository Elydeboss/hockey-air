# hockey-air

**A neon-styled air hockey game you can play anywhere - against the computer, a friend nearby, or people online.**

## What Makes It Special

- **Glowing neon visuals** with particle sparks, screen shake, and smooth animations
- **Realistic puck physics** - the puck bounces, glides, and reacts naturally to hits
- **Play three ways**: Battle smart AI, share a screen with a friend, or create online rooms to play across devices
- **Works everywhere** - in your browser, on your phone, or installed as an app
- **No waiting** - instant play, no signup needed

## How to Play

**Goal:** Hit the puck into your opponent's goal. First to the target score wins!

**Controls:**
- Move your mouse or touch and drag to control your mallet
- Second player (local): Use WASD or Arrow keys
- Press ESC or P to pause

**Game Modes:**
- **VS Computer** - Choose from Easy, Medium, Hard, or Pro difficulty
- **VS Player 2** - Play on the same screen with a friend
- **Online** - Create a room with a code and invite anyone to join

## Features

### Game Options
- Pick your winning score: 3, 5, 7, or 10 points
- Choose table layout: Horizontal (landscape) or Vertical (portrait)
- Adjust AI difficulty to match your skill level

### Online Play
- Create rooms with simple 4-letter codes (like "A7B2")
- Join friends by entering their room code
- Play smoothly across different devices

### Polish & Details
- Sparks fly when the puck hits walls and mallets
- The puck leaves a glowing trail as it moves
- Goals flash with celebration effects
- Confetti bursts when you win
- Sound effects for every hit and score

## Technical Details

Built as a Progressive Web App (PWA) with:
- HTML5 Canvas for smooth 60fps gameplay
- WebSocket-based online multiplayer
- React Native mobile app version
- Responsive design that adapts to any screen size

## Getting Started

Simply open `air_hockey.html` in your browser to play single-player or local multiplayer, or use the full version with online support at `web/public/game.html`.

For the online multiplayer experience, run the Node.js server from `server/server.js`.

## Android App (APK)

The mobile app bundles the full game, so **VS Computer and 2-player work completely offline**. Only Online mode needs a connection.

**Preview on your phone with Expo Go** (no APK needed): install Expo Go, then

```bash
cd mobile
npm install
npm start        # scan the QR code with Expo Go
```

**Build the APK in the cloud with EAS** (no local Android SDK required):

```bash
npm i -g eas-cli
eas login
cd mobile
eas build -p android --profile apk    # → downloadable APK link when done
```

> EAS manages its own keystore by default. To keep EAS builds installable over the locally-built APK (same signature), run `eas credentials` once and upload the local keystore instead.

**Build locally** (Android SDK + JDK 17 required):

```bash
cd mobile
npm install
npm run build:game        # bundle web/public/game.html into the app
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

Release builds are signed with a keystore that lives **outside** the repo, referenced by the gitignored `android/keystore.properties`:

```properties
storeFile=/absolute/path/to/air-hockey-release.keystore
storePassword=...
keyAlias=airhockey
keyPassword=...
```

> **Back up the keystore and its passwords somewhere safe.** Losing them means the app can never be updated — Android refuses updates signed with a different key.

To ship a new build: bump `versionCode` in `mobile/app.json`, rebuild, and copy the APK over `web/public/downloads/`. The website's "Android App" button serves it from `/download`, which also records each download in the analytics database.

## Analytics Dashboard

A SvelteKit app (`dashboard/`) tracks page views, games played (per mode + difficulty), PWA installs, APK downloads, online matches, client errors, FPS, load time, and WebSocket latency.

**Run locally:**

```bash
cd dashboard
npm install
npm run build
MONGODB_URI=mongodb://localhost:27017/air-hockey ADMIN_KEY=your-key npm start
# → open http://localhost:3000/admin, enter your ADMIN_KEY
```

**Deploy (Render):** create a Web Service with root directory `dashboard`, build `npm ci && npm run build`, start `npm start`, and set:

| Env var | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string (free M0 tier is enough) |
| `ADMIN_KEY` | Dashboard password — use a long random value, never the dev default |
| `ORIGIN` | The dashboard's own URL, e.g. `https://hockey-air-dashboard.onrender.com` |

The game site and the Android app already point at `https://hockey-air-dashboard.onrender.com`; if you deploy under a different URL, update `TRACK_SERVER` in `web/public/index.html`, `web/public/game.html`, and the APK's build script.

## Scaling Notes

- **Game server**: rooms live in memory and each active room runs a 60Hz tick — a single small instance comfortably handles thousands of concurrent players. A hard cap (`MAX_ROOMS = 250`) returns "Server busy" before the box runs out, dead connections are reaped by a 30s heartbeat, and deploys shut down gracefully. Scaling past one instance needs sticky sessions (rooms can't move between processes).
- **Analytics**: telemetry is fire-and-forget (sendBeacon, no-cors), rate-limited per IP, and MongoDB collections carry TTL indexes (30–180 days) so they stay bounded.
- **Render free tier** sleeps after ~15 idle minutes — the first online match after a sleep takes ~50s to cold-start, and in-memory rooms vanish on redeploy.
- **Load test**: `node scripts/loadtest/ws-load.js --url ws://localhost:3000 --rooms 100 --duration 60`
- **Health check**: `GET /healthz` on the game server returns live room/client counts and uptime.
