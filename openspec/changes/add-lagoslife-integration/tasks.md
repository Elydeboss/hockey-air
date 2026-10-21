# Tasks: add-lagoslife-integration

## 1. Embedding foundations

- [ ] 1.1 Scope framing headers in `web/server.js`: CSP `frame-ancestors` + no `X-Frame-Options` on the resolved `game.html` path only; `FRAME_ANCESTORS` env (default: verified LagosLife world origins); all other routes unchanged
- [ ] 1.2 Add `https://lagoslife.app` to the WebSocket upgrade origin allow-list
- [ ] 1.3 Verify portrait 375×812 scaling, audio-after-gesture, and no restricted APIs; fix gaps found
- [ ] 1.4 Wire `Vatar.onPause`/`onResume` to the existing pause system in lagoslife mode
- [ ] 1.5 Header checks: `curl -sI` game.html vs `/` shows CSP-present/XFO-absent vs XFO-present

## 2. Client mode, identity, leaderboard

- [ ] 2.1 `?world=vatar` detection + SDK script load guard (3 s timeout, degrade to standalone, zero SDK calls when absent)
- [ ] 2.2 Session lifecycle: `init()` once, in-memory identity, jittered ~10 min refresh, `session_expired` recovery
- [ ] 2.3 LagoslLife menu entries (Match, Leaderboard) using the existing overlay/screen pattern; player name display
- [ ] 2.4 `Vatar.match.onUpdate` → `match.started`/`match.settled` relay messages to the server
- [ ] 2.5 `submitScore(goals)` on completed ai/online games only; `too_soon` coalescing; never for local 2P
- [ ] 2.6 Leaderboard screen: top 50 + own rank, 30 s in-memory cache, inline errors
- [ ] 2.7 Telemetry suppression in lagoslife mode in `analytics.js` (no page-view/game/perf/PWA events, no id persistence, errors sans identity)
- [ ] 2.8 Client interpolation for 30 Hz state (lerp between last two states)

## 3. Server Vatar client

- [ ] 3.1 New `web/vatar.js` (CommonJS, no deps): `verifySession` (SHA-256(token) cache until exp−60 s, inflight dedupe, ≤8/s pacer honoring `Retry-After`), `getMatch`, `submitResult` (exact 5-line HMAC material, `v1=` signature, whole-second timestamp), `verifyWebhookSignature` (constant-time `sha256=` compare)
- [ ] 3.2 Env plumbing: `VATAR_SECRET`, `VATAR_RESULTS_SECRET`, `VATAR_WEBHOOK_SECRET`, `VATAR_API_BASE`; README table

## 4. Match rooms and results

- [ ] 4.1 Match-keyed rooms (seats=2) + `bind_match {matchId, session}` WS message: verify session → `GET /matches/{id}` membership/status → seat assignment
- [ ] 4.2 Seat identity in `game_start` (both names), rejection codes (`not_a_player`, `match_full`, `match_not_joinable`, `vatar_unavailable`, `session_expired`, `session_invalid`)
- [ ] 4.3 Walkover/draw rules: 60 s reconnect grace on disconnect → walkover; both-gone/fault → `draw`; unfilled/past-deadline → terminal release
- [ ] 4.4 Result queue: fetch fresh nonce per attempt, backoff 30 s → 2 m → 10 m → 30 m, exactly-once settlement on 200 or same-winner `already_settled`, drain on SIGTERM
- [ ] 4.5 `POST /vatar/webhook`: raw-body HMAC verify, `X-Vatar-Delivery` dedupe, 5 s ack, async processing with re-GET before acting

## 5. Scale and resilience

- [ ] 5.1 Extract `web/room-registry.js` interface; move all `rooms`/`roomCodes` Map access behind it (matchId-keyed and code-keyed)
- [ ] 5.2 `MAX_ROOMS` → env-tunable default 1000; `STATE_HZ` env (default 30) compact-key broadcast `{t,p,m,s,g,w}`
- [ ] 5.3 Extend `/healthz`: matchRooms, waitingMatchRooms, stateHz, verifyCache {entries, hits, misses, inflight}, vatar {state, verifyCalls1m, lastErrorAt}, resultQueue {pending, oldestAgeSec}
- [ ] 5.4 `scripts/loadtest/mock-vatar.js`: session/verify, GET match with rotating nonce, result endpoint with full HMAC verification
- [ ] 5.5 Extend `scripts/loadtest/ws-load.js` with `--mode rooms|matches` and a 1000-room profile; PASS = all joined, 0 errors, p95 gap < 50 ms, RSS < 2 GB

## 6. APK + docs

- [ ] 6.1 `mobile/scripts/build-game.js`: strip the Vatar SDK script tag from the APK bundle
- [ ] 6.2 README: LagosLife section (setup, keys, sandbox approval flow), env var table, Redis seam scaling notes
- [ ] 6.3 End-to-end sandbox run: `VATAR_API_BASE` at mock → bind → play → result verified by mock; then real sandbox keys walkthrough

## Validation gates

- [ ] `openspec validate add-lagoslife-integration --strict` green (this change)
- [ ] Load test PASS in both modes
- [ ] Webhook negative tests: tampered body → 401; replayed delivery id → 200 no-op
- [ ] Result idempotency: replayed same winner → treated settled, no duplicate error surfaced
