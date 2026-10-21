# leaderboards Specification (delta)

## ADDED Requirements

### Requirement: Score submission

The client SHALL submit the goals credited to that player by the authoritative
scoreboard in a single completed game as the leaderboard score, and only in
modes whose score the server enforced.

#### Scenario: Score after an embedded game

- **WHEN** a game completes in lagoslife mode in vs-AI or online mode
- **THEN** the client submits that player's goal tally for the finished game
  via the platform score API

#### Scenario: Local two-player is never submitted

- **WHEN** a local 2-player game completes in lagoslife mode
- **THEN** no score is submitted, because both mallets are controlled by one
  player

#### Scenario: Platform rate limit

- **WHEN** a submission is rejected as too soon
- **THEN** the client coalesces and resubmits the latest tally after the
  platform's cooldown, dropping older tallies harmlessly because the platform
  keeps the best value

#### Scenario: Standalone play never submits

- **WHEN** a game completes outside lagoslife mode
- **THEN** no score submission occurs

### Requirement: Leaderboard surfacing

The game SHALL expose the platform leaderboard only in lagoslife mode, render
the player's own rank alongside the top entries, and respect the platform's
read rate limit.

#### Scenario: Viewing the leaderboard

- **WHEN** the player opens the leaderboard entry in lagoslife mode
- **THEN** the top 50 plus the player's own rank are rendered, with responses
  cached in memory for 30 seconds against the read limit

#### Scenario: Leaderboard failure is non-blocking

- **WHEN** the leaderboard call fails or is rate-limited
- **THEN** an inline error is shown and play continues unaffected
