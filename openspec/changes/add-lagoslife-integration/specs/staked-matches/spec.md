# staked-matches Specification (delta)

## ADDED Requirements

### Requirement: Match-to-room binding

The server SHALL bind verified players into match-keyed rooms only after both
session verification and platform match membership checks, and SHALL support
two-seat matches only.

#### Scenario: Successful bind

- **WHEN** a verified player sends a bind request for a match
- **THEN** the server verifies the session, fetches the match from the platform
  to confirm it is open or playing and that the player is a participant, and
  assigns the seat matching the platform's player order in the match-keyed room

#### Scenario: Play starts when both seats bind

- **WHEN** both seats of a playing match are bound
- **THEN** gameplay starts with the same physics and tick loop as free rooms,
  and both clients receive a start message carrying stake, seat, and names

#### Scenario: Rejections

- **WHEN** a player tries to bind a match they are not in, a full match, or a
  cancelled or void match
- **THEN** the server rejects with not-a-player, match-full, or
  match-not-joinable respectively

### Requirement: Friendly and staked matches share one path

Stake-0 friendly matches SHALL run the identical binding, gameplay, and result
flow as staked matches, and platform approval errors SHALL surface as readable
guidance instead of dead ends.

#### Scenario: Friendly match

- **WHEN** a match is created with zero stake
- **THEN** the same binding, gameplay, and result flow runs as for staked
  matches

#### Scenario: Staked play not yet approved

- **WHEN** the platform rejects match creation or joining because staked play
  is not available
- **THEN** the UI explains that staked matches are not available yet and offers
  friendly play instead

#### Scenario: Money stays on the platform

- **WHEN** match details are displayed
- **THEN** stake and payout information comes from the platform's match state
  relayed by the client, and the server never holds or moves player balances

### Requirement: Server-authoritative result submission

The server SHALL submit match results itself using the platform's signature
scheme, SHALL treat settlement as exactly-once, and SHALL keep retrying inside
the platform's refund deadline.

#### Scenario: Signed result on game over

- **WHEN** a match room's game ends with a winner
- **THEN** the server fetches a fresh match nonce, and posts the winning
  platform player id with the documented HMAC signature over method, path,
  timestamp, nonce, and body hash

#### Scenario: Idempotent settlement

- **WHEN** the platform accepts the result or reports it already settled with
  the same winner
- **THEN** the match is marked settled exactly once and clients are notified

#### Scenario: Retry inside the deadline

- **WHEN** submission fails with a network, server, or rate-limit error
- **THEN** the server retries with growing backoff and a fresh nonce per
  attempt, well inside the platform's two-hour refund deadline, and drains the
  queue best-effort on shutdown

### Requirement: Timeouts, abandonment, and draws

The server SHALL resolve interruptions deterministically: reconnect grace before
a walkover, and the draw outcome reserved exclusively for abandonment or
unresolvable faults.

#### Scenario: Disconnect with reconnect grace

- **WHEN** one bound player disconnects during play
- **THEN** the opponent is notified and a 60-second grace window runs; a
  reconnecting player resumes via a fresh bind, otherwise a walkover win is
  submitted for the remaining player

#### Scenario: Draw is fault-only

- **WHEN** both players are gone past the grace window, or a server-side fault
  makes the result undeterminable
- **THEN** the server submits a draw outcome, which the platform refunds — a
  genuine tie is impossible in a first-to-N game

#### Scenario: Unfilled match cancellation

- **WHEN** a waiting match is cancelled and refunded by the platform after its
  fill deadline
- **THEN** the server learns via webhook or client relay, verifies with a
  single fetch, releases the room, and notifies the bound player

#### Scenario: Past-deadline terminal state

- **WHEN** a result could not be delivered by the platform's deadline and a
  re-fetch shows the match is no longer playing
- **THEN** the server treats the match as terminal and releases the room

### Requirement: Webhook receiver

The server SHALL accept platform webhooks with signature verification,
delivery deduplication, a fast acknowledgement, and re-verification before any
state change.

#### Scenario: Valid webhook

- **WHEN** a webhook arrives with a valid signature over the raw body
- **THEN** the server acknowledges within the platform's 5-second window and
  processes the event asynchronously

#### Scenario: Duplicate delivery

- **WHEN** a delivery id was already processed
- **THEN** the server acknowledges success without reprocessing

#### Scenario: Invalid signature

- **WHEN** the signature is invalid
- **THEN** the server responds unauthorized and processes nothing

#### Scenario: Webhook is a nudge

- **WHEN** a webhook implies match state the server still considers playing
- **THEN** the server re-verifies via the platform fetch endpoint before acting

### Requirement: Rebind and resume

The client SHALL recover into a playing match automatically after reload or
resume, and the server SHALL restore the room deterministically.

#### Scenario: Auto-rebind on load or resume

- **WHEN** a lagoslife client loads or resumes while its platform match is
  playing
- **THEN** it automatically sends a bind request, the server re-verifies via a
  fetch, recreates the room, and restarts the current game at 0–0 as the
  documented fairness rule
