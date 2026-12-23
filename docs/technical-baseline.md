# UNO Realtime Game — Technical Baseline

## 1. Project Overview

A real-time multiplayer card game built using React, Node.js,
Express and Socket.IO.

The current implementation supports two-player matches with
a simplified UNO ruleset.

This document establishes the technical baseline before
the portfolio upgrade.

## 2. Development Environment

| Component | Version           |
| --------- | ----------------- |
| Node.js   | 22.14.0           |
| npm       | 11.5.2            |
| Git       | 2.56.1            |
| React     | ^19.2.4           |
| Vite      | 8.0.8 (installed) |
| Express   | ^5.2.1            |
| Socket.IO | ^4.8.3            |

## 3. Repository

- Repository: https://github.com/dani-sink/uno-realtime-game
- Baseline branch: main
- Root directory: C:\projects\uno-realtime-game
- Working tree: Clean before upgrade
- Repository visibility: Public

## 4. Existing Architecture

- Front end: React and CSS
- Back end: Node.js and Express
- Communication: Socket.IO
- Game state: In-memory Map
- Player identification: Socket ID
- Server entry point: server/index.js
- Main game interface: client/src/pages/RoomPage.jsx

## 5. Existing Functionality

- Real-time multiplayer connections
- Room creation and joining
- Two-player matches
- Deck generation and shuffling
- Initial card distribution
- Turn management
- Card ownership and move validation
- Number, Skip, Draw Two and Wild cards
- Wild color selection
- Card drawing
- Discard pile reshuffling
- Win detection
- Basic disconnect handling
- Responsive interface

## 6. Baseline Testing

Local execution:

- Server starts successfully on port 3002.
- Vite starts successfully on port 5173.
- Socket.IO connections are established.
- Client dependencies install successfully.

Previously reported server gameplay verification:

- 14 tests passed.
- 0 tests failed in the normal gameplay suite.

Known edge-case defects remain documented below.

Browser-level interaction, mobile rendering and visual
regression tests remain outstanding.

## 7. Known Issues

| ID      | Severity             | Description                                            | Status |
| ------- | -------------------- | ------------------------------------------------------ | ------ |
| BUG-001 | Critical             | Duplicate room joining can start a self-match          | Open   |
| BUG-002 | Critical             | Malformed event payloads can cause exceptions          | Open   |
| BUG-003 | Critical             | Deck reshuffling can lose remaining cards              | Open   |
| BUG-004 | Critical             | Finished rooms can retain previous game state          | Open   |
| BUG-005 | High                 | Leave Game does not notify the server                  | Open   |
| BUG-006 | High                 | Room membership and private channels require isolation | Open   |
| BUG-007 | High                 | Player identity is tied to temporary socket IDs        | Open   |
| BUG-008 | High                 | Editable room ID affects active gameplay requests      | Open   |
| BUG-009 | Medium               | Player names are not stored by the server              | Open   |
| BUG-010 | Medium               | Server and client configuration is hardcoded           | Open   |
| BUG-011 | Medium (provisional) | Second regular Chrome tab displays disconnected status | Open   |

### BUG-011 — Browser connection issue

Identified during source cleanup regression testing.

Observed behavior:

- Chrome with two regular tabs: Failed.
- Chrome regular and incognito windows: Passed.
- Firefox with two regular tabs: Passed.

Root cause: Not yet established.
Workaround: Use Firefox or Chrome incognito.
Investigation scheduled for Phase 3 — Room Management
and Reliability.

Severity ratings are preliminary engineering assessments.

## 8. Technical Debt

| ID       | Description                                           | Status |
| -------- | ----------------------------------------------------- | ------ |
| DEBT-001 | 1,143 dependency files tracked by Git                 | Open   |
| DEBT-002 | Missing root .gitignore                               | Open   |
| DEBT-003 | Missing root README                                   | Open   |
| DEBT-004 | Server responsibilities concentrated in index.js      | Open   |
| DEBT-005 | Missing server start script                           | Open   |
| DEBT-006 | Placeholder npm test script                           | Open   |
| DEBT-007 | Obsolete commented-out code                           | Open   |
| DEBT-008 | Repeated validation and broadcasting logic            | Open   |
| DEBT-009 | Missing automated regression test suite in repository | Open   |
| DEBT-010 | Missing CI/CD configuration                           | Open   |
| DEBT-011 | Keyboard accessibility requires improvement           | Open   |

## 9. Dependency Security

The client installation reported 15 vulnerabilities:

| Severity | Count |
| -------- | ----: |
| Critical |     1 |
| High     |    10 |
| Moderate |     3 |
| Low      |     1 |
| Total    |    15 |

Affected packages, exploitability and available fixes must
be investigated before deployment.

The server dependency audit remains outstanding.

### Dependency Remediation — December 13, 2026

Both server and client dependency trees were audited
and updated using npm audit fix without the --force flag.

| Audit                          | Before | After |
| ------------------------------ | -----: | ----: |
| Server dependencies            |      8 |     0 |
| Client dependencies            |     15 |     0 |
| Client production dependencies |      3 |     0 |

Verification:

- Server startup: Passed
- Client startup: Passed
- Production build: Passed
- Gameplay regression smoke tests: 7/7 passed

Vite was upgraded from 8.0.8 to 8.4.2.

Both package.json files remained unchanged.
Dependency changes were confined to the lock files.

All previously reported dependency vulnerabilities
have been resolved. Application-level security issues
remain subject to separate investigation.

## 10. Missing Features

- Reverse cards
- Wild Draw Four cards
- UNO declarations
- Three-player and four-player matches
- Proper room departure
- Reconnection and session recovery
- Rematch functionality
- Production deployment

## 11. Upgrade Principles

- Preserve functioning code whenever possible.
- Fix existing defects before expanding gameplay.
- Maintain server-authoritative game state.
- Protect private player information.
- Introduce automated regression tests.
- Keep dependencies reproducible.
- Refactor incrementally.
- Document significant architectural decisions.
- Verify changes before merging them.

## 12. Completion Criteria

The upgraded application should provide:

- Reliable multiplayer matches for two to four players.
- Correct and thoroughly tested game rules.
- Secure room management and player sessions.
- A polished, responsive and accessible interface.
- Automated unit, integration and end-to-end tests.
- Production-ready configuration.
- Public deployment.
- Professional technical documentation.

## 13. Source Cleanup Results — December 14, 2026

- Removed unused client imports.
- Removed obsolete commented-out implementations.
- Reduced App.jsx from 99 lines to 7 lines.
- Removed the unused chalk dependency.
- Moved the root socket.io-client dependency to devDependencies.
- Configured Prettier and formatting scripts.
- Formatted all 18 application source files.
- Established consistent LF line endings using .gitattributes.

### Verification

| Check                          | Result               |
| ------------------------------ | -------------------- |
| Prettier                       | Passed               |
| ESLint                         | 0 errors, 0 warnings |
| Server syntax                  | Passed               |
| Production build               | Passed               |
| Server dependency audit        | 0 vulnerabilities    |
| Client dependency audit        | 0 vulnerabilities    |
| Firefox regression smoke tests | 8/8 passed           |
| Production asset hashes        | Unchanged            |

BUG-011 remains open for further investigation.
