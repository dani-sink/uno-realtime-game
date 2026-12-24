# Server Architecture

## 1. Overview

The backend was originally organized around a central server factory
that handled networking, room management, game initialization,
gameplay rules, state mutations, validation, and event broadcasting.

The server architecture refactor separates these responsibilities into
dedicated modules while preserving the existing client-server contract
and gameplay behavior.

## 2. Architecture

The backend follows a modular, layered architecture.

```mermaid
flowchart TD
    A["React Client"] <-->|Socket.IO| B["Server Factory"]
    B --> C["Socket Handler Registration"]

    C --> D["Room Handlers"]
    C --> E["Gameplay Handlers"]

    D --> F["Room Management"]
    D --> G["Game State"]
    E --> H["Game Actions"]

    D --> I["Validation and Broadcasting"]
    E --> I

    H --> J["Game Rules"]
    H --> K["Deck Operations"]
    H --> G

    F --> G
    G --> K

    I --> L["Socket Payload Builders"]
    L --> G
```

Socket handlers coordinate client requests and responses.
Room management and game domain modules are responsible for
application rules and state transitions without performing
Socket.IO operations directly.

## 3. Directory Structure

```text
server/
├── index.js
├── createServer.js
├── game/
│   ├── deck.js
│   ├── gameActions.js
│   ├── gameRules.js
│   └── gameState.js
├── rooms/
│   └── roomManager.js
└── socket/
    ├── broadcasts.js
    ├── gameplayHandlers.js
    ├── payloads.js
    ├── registerHandlers.js
    ├── roomHandlers.js
    └── validation.js
```

## 4. Module Responsibilities

| Module                | Responsibility                                                             |
| --------------------- | -------------------------------------------------------------------------- |
| `index.js`            | Starts the HTTP server.                                                    |
| `createServer.js`     | Configures Express, HTTP, Socket.IO, and server-instance dependencies.     |
| `deck.js`             | Deck creation, shuffling, and discard recycling.                           |
| `gameRules.js`        | Move legality, wild color validation, and turn advancement rules.          |
| `gameState.js`        | Game initialization, state queries, turn advancement, and game completion. |
| `gameActions.js`      | Executes card-playing and card-drawing operations.                         |
| `roomManager.js`      | Room creation, admission, and departure lifecycle.                         |
| `registerHandlers.js` | Registers connection-specific event handlers.                              |
| `roomHandlers.js`     | Coordinates room joining, leaving, and disconnections.                     |
| `gameplayHandlers.js` | Coordinates gameplay requests and responses.                               |
| `validation.js`       | Validates socket requests and gameplay prerequisites.                      |
| `payloads.js`         | Constructs public room-state payloads.                                     |
| `broadcasts.js`       | Distributes shared updates, private hand updates, and action errors.       |

## 5. Design Decisions

### Server-authoritative state

The server remains the source of truth for gameplay, room membership,
card ownership, turn management, and game completion.

Client requests are validated before gameplay operations are executed.

### Separation of networking and domain logic

Game and room management modules do not directly depend on Socket.IO.
Socket handlers translate incoming requests into domain operations
and communicate their results to clients.

### Dependency injection

Initial and recycled deck shuffling functions can be injected into
the server factory, enabling deterministic automated tests.

### State isolation

Each server instance owns its own in-memory room state.
Shared game updates and private player hands are communicated
through separate channels.

### Backward compatibility

The refactor preserves the existing socket event contract,
gameplay rules, and frontend implementation.

## 6. Testing and Verification

The original 162-test regression suite was preserved.

An additional 49 direct unit tests were introduced:

| Module          | New tests |
| --------------- | --------: |
| Game rules      |        10 |
| Game state      |         9 |
| Deck operations |         6 |
| Game actions    |        11 |
| Room management |        13 |
| Total           |        49 |

Final verification completed on December 23, 2026:

- Automated tests: 211/211 passed.
- Five consecutive full regression runs: passed.
- Browser smoke tests: 9/9 passed.
- Source and test formatting: passed.
- JavaScript syntax verification: passed.
- Frontend ESLint and production build: passed.

These results establish a verified regression baseline, rather than
a guarantee of complete test coverage or defect-free operation.

## 7. Refactoring Outcome

The central server factory was reduced from 754 lines to 44 lines,
with its previous responsibilities distributed across 11 new modules.

The resulting architecture improves:

- Separation of concerns.
- Maintainability and readability.
- Testability of individual domain operations.
- Localization of gameplay and networking defects.
- Extensibility for future application features.

## 8. Current Scope and Limitations

The application continues to support its existing two-player
simplified ruleset.

Persistent player identities, session recovery, additional player
counts, persistent storage, and production configuration remain
outside the scope of this refactor.

The backend is modular but continues to operate within a single
server process. It has not been converted into a microservices
architecture.
