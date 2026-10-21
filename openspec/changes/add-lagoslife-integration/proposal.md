# Add LagosLife Integration

## Why

LagosLife (the Vatar Games platform) distributes HTML5 games inside its world with
built-in player identity, leaderboards, and staked 2–4 player matches paid in
in-game money — developers keep 40% of the house cut on matches. The game already
meets the hard parts of the platform's shape (portrait touch canvas, mobile-first
controls, server-authoritative physics), so distribution through LagosLife is the
highest-leverage growth and revenue path. The standalone site, PWA, and Android APK
keep working exactly as they do today.

## What Changes

Five new capabilities:

- **game-embedding** — the game page becomes frameable by LagosLife (scoped CSP
  `frame-ancestors`, no `X-Frame-Options` on `game.html` only), runs under the
  iframe constraints (375×812 portrait, audio after first gesture, no popups or
  restricted APIs), detects the LagosLife context (`?world=vatar` + SDK init) and
  degrades to today's standalone behavior when absent, suppresses personal
  telemetry in that mode, and honors platform pause/resume.
- **player-identity** — pseudonymous Vatar player identity in embedded mode:
  client session lifecycle via the SDK, server-side session verification on demand
  (cached within the platform's 600 calls/min budget), identity attached to match
  seats, nothing persisted.
- **leaderboards** — a per-player goals leaderboard fed by `Vatar.submitScore`
  (goals credited by the authoritative scoreboard in one completed game) with a
  rate-compliant in-game leaderboard view.
- **staked-matches** — Vatar matches (friendly stake-0 and staked) bound to
  server-side match rooms: seat binding after server-side verification, the
  existing game loop as the match engine, server-authoritative results submitted
  with the documented HMAC signature scheme, idempotent settlement, walkover/draw
  rules on abandonment, and a verified webhook receiver.
- **scale-resilience** — the engineering floor for ~2k concurrent players on a
  single node: capacity-tuned limits, 30 Hz compact-key state broadcast with
  client interpolation, session-verify caching and pacing against the platform
  rate budget, graceful behavior when the platform API is down, extended health
  metrics, a match-mode load test with a mock Vatar API, and a room-registry seam
  that keeps the Redis scale-out path open without implementing it.

## Impact

- Affected specs: game-embedding, player-identity, leaderboards, staked-matches,
  scale-resilience (all new).
- Affected code (implementation phase, after this spec): `web/server.js` (headers,
  WS origin, match rooms, result queue, registry, health), `web/public/game.html`
  (SDK guard, mode UI, leaderboard, pause wiring, interpolation), `web/public/analytics.js`
  (mode suppression), new `web/vatar.js` + `web/room-registry.js`,
  `scripts/loadtest/*`, `mobile/scripts/build-game.js`, `README.md`.

## Out of Scope

- Vatar purchases/monetization (`Vatar.purchase`, product catalog, delivery flow).
- 3- and 4-seat matches (air hockey is 1v1; seats=2 only).
- Horizontal multi-node scaling (Redis room registry implementation, load
  balancer config) — the seam is specified, the deployment is not.
- Changes to the standalone free-play rooms, PWA install flow, APK shell, or the
  analytics dashboard's data model.
