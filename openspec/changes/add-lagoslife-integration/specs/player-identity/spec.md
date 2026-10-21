# player-identity Specification (delta)

## ADDED Requirements

### Requirement: Client session lifecycle

The client SHALL initialize the Vatar session once per page load, keep the
session token fresh, and never persist identity beyond page lifetime.

#### Scenario: Session establishment

- **WHEN** the game enters lagoslife mode
- **THEN** it calls `Vatar.init()` exactly once, keeps `{playerId, name, avatar}`
  in memory, and tracks the session token with its expiry

#### Scenario: Proactive token refresh

- **WHEN** the cached token is within 2 minutes of expiry, or the server reports
  `session_expired`
- **THEN** the client obtains a fresh token via `Vatar.session()` and re-presents
  it, with refresh timing jittered around the 10-minute mark to stay inside the
  platform's per-player rate limit

#### Scenario: No identity persistence

- **WHEN** the player identity is used or displayed
- **THEN** only the Vatar pseudonymous name is shown, no accounts are created,
  no personal data is requested, and nothing is written to storage

### Requirement: Server-side session verification on demand

The server SHALL verify a player's session token only when a match-affecting
action requires it, SHALL cache verification results, and SHALL keep free play
independent of the platform's availability.

#### Scenario: Verification before match actions

- **WHEN** a client sends a match-affecting message carrying a session token
- **THEN** the server verifies it against the platform session endpoint and
  caches the result keyed by token hash until 60 seconds before expiry

#### Scenario: Free play never verifies

- **WHEN** a socket connects or sends room create/join/input messages
- **THEN** the server performs no platform verification and free play works
  regardless of platform availability

#### Scenario: Expired or invalid token

- **WHEN** verification returns an expiry or invalid-token error
- **THEN** the server replies `session_expired` so the client refreshes its
  token, and configuration-level errors (wrong mode, wrong game, bad secret)
  are logged and surfaced as `session_invalid`

### Requirement: Identity propagation into match rooms

The server SHALL attach verified identity to match seats for display purposes
only, persisting nothing.

#### Scenario: Seats carry display names

- **WHEN** a verified player binds into a match room
- **THEN** the room stores that seat's platform player id and display name, and
  game start messages carry both sides' names

#### Scenario: Unverified socket in a match room

- **WHEN** a session fails or loses verification while the socket stays open
- **THEN** free play continues but every match-affecting message is rejected
