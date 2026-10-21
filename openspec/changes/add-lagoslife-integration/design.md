# Design: add-lagoslife-integration

## Context

Vatar embeds the game in a sandboxed cross-origin iframe and gives us
pseudonymous players, a best-value leaderboard API, and staked 1v1 matches whose
stakes/payouts it holds itself — gameplay runs on our server, and we report the
winner with an HMAC-signed request. The existing server is a single Node process
serving static files + WebSocket rooms; the game is a self-contained HTML file.

Non-goals (from proposal.md) bound every decision below.

## Decisions

### D1. Score = goals in one completed game

`Vatar.submitScore` keeps the best whole number per player. Career wins would tie
everyone together and are uncomparable across first-to-3/5/7/10 settings; goals
scored in a single completed game is bounded by the winning score the server
itself enforced (in online play), differentiates skill, and survives the
"numbers only" rule. Local 2P is never submitted — both mallets are one player's
hands.

### D2. Identity: verify on demand, cache aggressively

Free play (AI / local 2P / WS rooms) never calls Vatar — it must work when Vatar
is down, and anonymous sockets must never cost API budget. Verification happens
only when a match-affecting message arrives (`bind_match`, result paths). The
server verifies `POST /session/verify` with `Authorization: Bearer $VATAR_SECRET`,
caches by SHA-256(token) until `exp − 60 s`, dedupes concurrent verifications of
the same token, and paces upstream calls at ≤8/s with 429 `Retry-After`
compliance. Budget: ~2k embedded players refreshing 15-minute tokens around the
10-minute mark (±90 s jitter) ≈ 200–250 verifies/min plus match GETs ≈ 300/min
worst steady state, under the 600/min limit with headroom for deploy storms.

### D3. Matches bind to match-keyed rooms; stake 0 is the same path

`bind_match {matchId, session}` → verify session → `GET /matches/{id}` (status ∈
{open, playing}, playerId ∈ players) → seat assignment in a room keyed by
matchId (not 4-letter codes; those stay for free rooms). Stake-0 friendlies run
the identical binding/gameplay/result flow — one code path keeps Vatar's ledger
consistent and matches their approval model. Seats=2 only.

### D4. The server owns the result; the client can never send one

The WS server is already authoritative for physics and score. On
`game_over(winner)` in a match room, the server maps the winning seat →
playerId, re-fetches the match for a fresh `nonce`, and POSTs the result:
`["POST", path, ts, nonce, sha256hex(body)].join("\n")` HMAC-SHA256 keyed by
`VATAR_RESULTS_SECRET`, `X-Vatar-Signature: v1=…`, `X-Vatar-Timestamp` in whole
seconds. 200 and `409 already_settled` (same winner) both mean settled exactly
once. Failures retry 30 s → 2 m → 10 m → 30 m, comfortably inside Vatar's 2-hour
refund deadline; shutdown drains the queue best-effort.

### D5. Draws and walkovers are the only `draw` sources

First-to-N air hockey cannot tie. `winner: "draw"` is reserved for
abandonment/fault: both players gone past the 60 s reconnect grace, or an
undeterminable server fault. Single disconnect → walkover win for the remaining
player after the grace. Unfilled matches (15 min) and past-deadline matches are
Vatar refunds; the server treats a re-GET showing non-`playing` as terminal and
releases the room. Resuming a playing match after a client reload restarts the
game 0–0 — a documented fairness rule.

### D6. Webhooks are a nudge, never proof

`POST /vatar/webhook` verifies `sha256=` HMAC of the raw body against
`VATAR_WEBHOOK_SECRET` (constant-time), acks 2xx inside the 5 s window, dedupes
on `X-Vatar-Delivery`, and processes asynchronously — always re-verifying state
with `GET /matches/{id}` before acting.

### D7. Framing is scoped by resolved path

Only `game.html` gets `CSP: frame-ancestors` (self + `FRAME_ANCESTORS` env, which
lists the verified LagosLife world hosts) and loses `X-Frame-Options`. Every
other route keeps today's `X-Frame-Options: DENY` and all existing security
headers. The WS origin allow-list gains `https://lagoslife.app`.

### D8. Telemetry is suppressed in LagosLife mode

LagosLife prohibits personal data collection; the iframe is third-party (storage
unreliable) and our analytics store `ipHash` + user agent per page view. In
lagoslife mode the client sends no page-view/game/performance/PWA events and
persists no ids; client errors are still sent (message/stack/url only, tagged
`lagoslife`). Standalone and APK telemetry are unchanged.

### D9. 30 Hz compact-state broadcast keeps 1k rooms inside the pipe

Today's broadcast ≈ 120 B × 2 clients × 60 Hz ≈ 14.4 kB/s/room → 1k rooms ≈
115 Mbps, too much. Broadcasting every 2nd tick with compact keys
(`{t,p,m,s,g,w}` ≈ 60 B) ≈ 29 Mbps at 1k rooms, with client-side interpolation
making 30 Hz visually smooth. The physics tick stays 60 Hz. `MAX_ROOMS` 250 →
1000 (env-tunable), keeping the graceful "Server busy" overflow.

### D10. Room registry seam, not a Redis implementation

All `rooms`/`roomCodes` Map access moves behind a `RoomRegistry` interface
(create/get/delete/forEach/count, keyed by free code or matchId). The in-memory
implementation ships; the README documents the Redis-backed implementation +
sticky-session routing as the N-node path. No behavior change.

### D11. Secrets and modes

Env-only: `VATAR_SECRET`, `VATAR_RESULTS_SECRET`, `VATAR_WEBHOOK_SECRET`,
`VATAR_API_BASE` (default `https://lagoslife.app`; the mock overrides it),
`FRAME_ANCESTORS`, `MAX_ROOMS`, `STATE_HZ`. Test (`vtr_test_…`) and live
(`vtr_live_…`) secrets never coexist in one environment; Vatar's `403
wrong_mode` is the backstop.

## Risks / Trade-offs

- **2 h deadline vs retry backoff** — mitigated by re-fetching the nonce per
  attempt and treating a re-GET with non-`playing` status as terminal.
- **5 s webhook window** — ack-first processing; heavy work is asynchronous.
- **Clock skew** (`stale_timestamp`) — refetch time and retry; the ±5 min
  tolerance is generous.
- **Cold-start 429 storms after deploys** — verify pacer + inflight dedupe +
  client backoff with jitter.
- **Score farming in AI mode** — acceptable at launch: AI mode requires the
  full game to complete on-device and `submitScore` is rate-limited to 1/20 s
  per player by the platform itself.
- **Match approval gating** — `not_available`/`friendly_only` surfaces readable
  copy with a friendly-play fallback rather than a dead end.
