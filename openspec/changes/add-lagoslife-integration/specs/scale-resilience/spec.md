# scale-resilience Specification (delta)

## ADDED Requirements

### Requirement: Single-node capacity for ~2000 concurrent players

The game server SHALL sustain roughly 2000 concurrent players (~1000 active
rooms) on a single node by tuning room limits and reducing state-broadcast
bandwidth without changing the 60 Hz physics simulation.

#### Scenario: Broadcast bandwidth ceiling

- **WHEN** 1000 rooms run simultaneously
- **THEN** state messages are broadcast at half the physics rate with compact
  field names, keeping aggregate egress around 30 Mbps or less

#### Scenario: Smooth rendering at reduced state rate

- **WHEN** a client receives state updates at the reduced rate
- **THEN** it interpolates between the last two states so movement stays
  visually smooth at display frame rate

#### Scenario: Room capacity overflow stays graceful

- **WHEN** the configurable room limit is reached
- **THEN** further room creations receive the existing visible server-busy
  error and the server remains healthy

### Requirement: Session verification within the platform rate budget

The server SHALL keep platform session-verification traffic within the
platform's 600 requests/minute budget under steady load and after cold starts,
using caching, in-flight deduplication, and pacing.

#### Scenario: Steady-state budget

- **WHEN** roughly 2000 embedded players refresh 15-minute tokens during normal
  play
- **THEN** average verification traffic stays below half the platform budget

#### Scenario: Cold-start storm

- **WHEN** the server restarts and many clients reconnect with the same tokens
- **THEN** concurrent verifications of one token collapse into a single
  upstream call, upstream calls are paced, and rate-limit responses are
  honored with their retry hint

#### Scenario: Free play has zero platform cost

- **WHEN** only free-play traffic exists
- **THEN** no platform verification calls are made at all

### Requirement: Graceful degradation when the platform is unavailable

The game SHALL keep every non-platform feature fully working during platform
outages, SHALL fail match binding with a clear error, and SHALL deliver owed
match results after recovery.

#### Scenario: Outage during free play

- **WHEN** the platform is unreachable
- **THEN** AI, local two-player, and free online rooms work normally

#### Scenario: Binding during outage

- **WHEN** a player tries to bind a match during an outage
- **THEN** they receive a platform-unavailable error and no partial state is
  created

#### Scenario: Result queue drains after recovery

- **WHEN** the platform recovers after an outage
- **THEN** queued match results are delivered with fresh nonces, and matches
  the platform already settled or refunded are recognized as terminal

### Requirement: Observability of integration state

The server SHALL expose its integration state through the existing health
endpoint so operators can see match load, cache efficiency, platform health,
and result-queue depth at a glance.

#### Scenario: Health report

- **WHEN** the health endpoint is polled
- **THEN** it reports match-room and waiting-room counts, verify-cache size
  and hit/miss/inflight stats, platform status and recent-error timing, result
  queue depth and oldest age, alongside the existing room/client/uptime fields

### Requirement: Load-test coverage of the match flow

The repository SHALL provide a repeatable load test that exercises rooms and
the full match flow against a mock platform, with objective pass criteria.

#### Scenario: Match-mode load run

- **WHEN** the load test runs in match mode against a local server with a mock
  platform API
- **THEN** it pairs players through bind flows, pumps inputs at match cadence,
  and passes only if every room joins, no errors occur, and 95th-percentile
  state gaps stay under 50 milliseconds

#### Scenario: Mock platform fidelity

- **WHEN** the mock platform is used
- **THEN** it implements session verification, match fetch with rotating
  nonces, and result submission including signature verification

### Requirement: Redis-ready room registry seam

The server SHALL access rooms only through a registry interface so that a
future Redis-backed implementation can enable multi-node scaling without game
logic changes.

#### Scenario: All room access through the registry

- **WHEN** game code creates, finds, counts, or removes a room — free or match
- **THEN** it does so only through the registry interface, never touching the
  underlying map directly

#### Scenario: Scaling path is documented

- **WHEN** an operator needs more than one node
- **THEN** the documentation describes the Redis-backed registry, sticky
  WebSocket routing, and state fan-out steps required, with no code changes to
  game logic anticipated
