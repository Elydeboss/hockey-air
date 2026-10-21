# game-embedding Specification (delta)

## ADDED Requirements

### Requirement: Scoped frameability of the game page

The game server SHALL make exactly the game page frameable by verified
LagosLife world hosts while every other route keeps its existing
frame-blocking headers.

#### Scenario: Game page is served for framing

- **WHEN** `/game.html` is requested over HTTP
- **THEN** the response carries `Content-Security-Policy` including
  `frame-ancestors 'self'` plus the hosts listed in the `FRAME_ANCESTORS` env
  (defaulting to the verified LagosLife world origins)
- **AND** the response carries no `X-Frame-Options` header

#### Scenario: Other pages stay unframeable

- **WHEN** any other static route is requested (`/`, `/index.html`, `/download`,
  assets)
- **THEN** the response keeps `X-Frame-Options: DENY` and all existing security
  headers unchanged

#### Scenario: Embedded WebSocket origin is accepted

- **WHEN** a WebSocket upgrade arrives with `Origin: https://lagoslife.app`
- **THEN** the handshake is accepted
- **AND** the existing origin allow-list (same origin, localhost, APK baseUrl)
  continues to behave exactly as before

### Requirement: Iframe runtime constraints

The game SHALL satisfy the platform's embedded-runtime rules: portrait-first
layout at 375×812 CSS px, touch-primary input, audio only after a user gesture,
and no use of popups, fullscreen, camera, microphone, geolocation, or clipboard.

#### Scenario: Portrait phone viewport

- **WHEN** the framed game renders at 375×812 CSS px
- **THEN** the canvas scales to fit without cropping and touch input maps 1:1
  to mallet movement

#### Scenario: Audio unlock

- **WHEN** any sound would first play
- **THEN** the audio context is created only after a user gesture has occurred

#### Scenario: No restricted APIs

- **WHEN** the game runs in any context
- **THEN** it never calls popup, fullscreen, camera, microphone, geolocation,
  or clipboard APIs

### Requirement: Platform pause and resume

The game SHALL freeze and restore play when the platform signals lifecycle
changes, without losing match binding or score.

#### Scenario: Platform pause mid-game

- **WHEN** the SDK delivers a pause signal during play
- **THEN** physics freeze, input stops, and a paused state is shown

#### Scenario: Platform resume

- **WHEN** the SDK delivers a resume signal
- **THEN** play resumes with the room binding, score, and clock state intact

### Requirement: LagosLife mode detection and standalone degradation

The game SHALL enter lagoslife mode only when launched with `?world=vatar` and
the SDK initializes successfully, and SHALL behave exactly as the current
standalone game otherwise.

#### Scenario: Embedded launch

- **WHEN** the page loads with `?world=vatar`, the SDK script loads, and
  `Vatar.init()` resolves within 3 seconds
- **THEN** the game enters lagoslife mode showing the player name and exposing
  Match and Leaderboard entries alongside the existing AI and local 2P entries

#### Scenario: Standalone or failed SDK

- **WHEN** the page loads without `?world=vatar`, or the SDK fails to load,
  times out, or rejects
- **THEN** the game behaves exactly as the current standalone build
  (AI / local 2P / free online rooms) and makes zero SDK calls

#### Scenario: APK bundle stays clean

- **WHEN** the Android build bundles the game HTML
- **THEN** the SDK script tag is stripped and standalone offline behavior is
  preserved

### Requirement: Telemetry suppression in lagoslife mode

The game SHALL NOT emit analytics events that carry or enable personal data
when running in lagoslife mode, and SHALL keep standalone telemetry unchanged.

#### Scenario: No analytics from the iframe

- **WHEN** the game runs in lagoslife mode
- **THEN** no page-view, game lifecycle, performance, or PWA events are sent,
  and no visitor or session ids are written to storage

#### Scenario: Errors without identity

- **WHEN** a client error occurs in lagoslife mode
- **THEN** the error event contains only message, stack, and URL tagged as
  coming from lagoslife — never player id, name, or avatar
