# Strike League

Strike League is a real-time multiplayer bowling game for office events. Players bowl simultaneously on independent lanes, while the server coordinates turns, scoring and tournament rounds. It also includes solo practice, Quick Match, Duel and Doubles.

## Run locally

Requires Node 22.23 or newer in the 22 line and pnpm 11.25.0. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
# http://localhost:3000
```

For a production build:

```sh
pnpm build
pnpm start
```

The server exposes `GET /health` and `GET /history`. Without `DATABASE_URL`, the latest 20 results are held in memory. To persist results, provide a PostgreSQL URL, run `pnpm migrate` once, then start the app with `DATABASE_URL` set. See `.env.example` for configuration.

## Gameplay

Players aim and set power and spin with pointer or touch gestures; keyboard controls are available through the Bowl button. Quick Match supports 2–8 players, Duel supports two, Doubles assigns four players to two teams, and Practice is solo. Standard games run ten timed frames. Each pin scores once; a spare adds 3 and a strike adds 5, for a maximum of 150 points.

Office Championship runs simultaneous qualification, semifinal and final rounds. Players carry their points forward, and ties at a cut advance together even if that exceeds the round cap. Disconnected players retain earned points and can resume in the same tab session. Results remain available for review.

## Architecture

The browser UI is React with Zustand state, built by Vite. Express serves the app and HTTP endpoints, while Socket.IO carries gameplay commands and room snapshots. The server is authoritative for room phases, deadlines, player turns and scores; clients cannot submit a score.

A throw follows this path:

1. The client normalizes the gesture into a shot command and sends it over Socket.IO.
2. The server validates the command with Zod and checks room membership, active turn identifiers, attempt, shot ID and deadline. It marks the shot pending before dispatch, preventing duplicate scoring.
3. A worker thread runs the fixed-step Rapier simulation. The sphere uses continuous collision detection; compound pin bodies transfer momentum through the rack. The simulation runs at 120 steps per second and stops when pins settle or after 540 steps.
4. The engine returns surviving pin IDs and poses. The server derives pins down from the before-and-after racks, then applies the score and any spare or strike bonus. The next simulation receives only the remaining pins.
5. The server sends sampled positions and orientations to the shooter for Three.js playback and coalesced room snapshots to players. Scoring does not run again on the client. Server timestamps and deadlines govern turn timing.
6. Completed results are stored as a ranked JSON snapshot in PostgreSQL, keyed by a unique match ID.

## Security and operational trade-offs

Guest resume uses a 24-byte random bearer secret in `sessionStorage`; it is omitted from room broadcasts. Player IDs are separate from transient socket IDs, so reconnecting can replace an older connection. Clearing the tab session or restarting the server loses resume access. Guest names are public display names, not durable identities.

Strict command validation, duplicate and deadline checks, and per-socket rate limits protect game state from invalid requests. They do not prove a human made a shot or prevent scripted valid inputs. Resume secrets should never be logged.

Physics runs in worker threads because asynchronous code alone would not prevent CPU-bound simulation from blocking Node's event loop. Up to six workers handle independent throws, with a queue capped at 512 waiting jobs. A stale worker result cannot update a later turn. The design favors a single room-owning process: active rooms are process-local and restart clears them. A broadcast adapter alone would not coordinate physics or room state across servers; multi-server operation needs room ownership and durable recovery. Full standings snapshots also grow with the player count.

Results use a compact ranked JSON snapshot for simple retrieval instead of per-player analytics. Failed database writes are logged without retry. There are no accounts, private leaderboard or anti-bot guarantees.

## Verification

```sh
pnpm test
pnpm install:browsers
pnpm e2e
pnpm load
```

Vitest covers rules and socket behavior. Playwright exercises browser interactions with Chromium and phone emulation; it uses a production build on port 3210, so rebuild after web changes. The load script runs one simultaneous frame in three rooms with 116 WebSocket clients and reports shot acknowledgement latency, including queue time and replay delivery. One local burst accepted 219 shots with zero errors (p50 25 ms, p95 192 ms); this is not a hosting capacity guarantee. Use an isolated test database or unset `DATABASE_URL` when testing.

WebGL 2 is required. Validate on target devices, networks and hosting before a large event; actual Safari, Android hardware, Render and Docker runtime still need validation.

## Deploy with Render

Create a Render Blueprint from `render.yaml` and review its service and database plans before applying. The Docker service runs the migration before deploy. Keep one instance because live rooms are process-local. Check `/health` and test with two browsers on the public origin. Set `PUBLIC_ORIGIN` if the proxy rewrites the host. For standalone Docker, build with `docker build -t strike-league .` and run with `docker run --rm -p 3000:3000 strike-league` for memory mode.
