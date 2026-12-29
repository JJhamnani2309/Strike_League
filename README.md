# Strike League

Simultaneous arcade bowling for office breaks. Open Solo practice to try a full five-frame game, or create a room and share its link or QR. Guests choose a nickname and avatar, tap Ready up, and the host starts. Late joiners see standings until the next lobby.

## Local setup

Use Node 22.23 or newer in the 22 line, and pnpm 11.25.0 (the version in package.json). Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
# http://localhost:3000
```

For phones, open the host computer's LAN address on both devices before sharing the invite. A QR containing localhost only works on the host. Allow the port through your local firewall as appropriate. Use HTTPS for public play.

```sh
pnpm build
pnpm start
# GET /health and GET /history
```

Without DATABASE_URL, the latest 20 results live in memory. To persist, create an empty PostgreSQL database, export DATABASE_URL in the shell, run `pnpm migrate` once, then start the app with that variable set. The idempotent initial migration in apps/server/db.js creates matches with a JSONB ranking. Environment variables are read from the process. See .env.example. Recent matches is under Create room. Results include public guest names, so use nicknames appropriate for public display.

## Playing

- Drag horizontally, then swipe up. Direction aims, speed and distance control power, and curvature adds spin. For precision use the left and right buttons and Bowl, or arrow keys and Enter.
- Quick Match takes 2–8 players. Duel takes two. Doubles assigns four players alternately to teams A and B and sums each pair's scores. Equal team totals draw. Practice is solo. Everyone gets an independent lane.
- Five frames, 25 seconds each. A strike ends a frame for that player. Otherwise take a second ball at the remaining pins. Frames advance when all finish or time runs out. Only shots received before the deadline count, with up to one second for pending simulations. A hard 150-second limit covers standard matches.
- Each fallen pin scores once. A spare adds 3 and a strike adds 5. Maximum 15 per frame, 75 per match. Individual ties compare strikes, then spares, then summed first-ball pins. Remaining ties share rank.

## Office Championship

2–128 players. After a ten-second intro, qualification has four 22.5-second frames. Up to 16 advance to three 20-second semifinal frames and up to four reach three 25-second final frames. Each cut takes the smaller of the cap and half the field rounded up, with a minimum of two. Everyone tied at the boundary advances even if the cap is exceeded. Each reveal takes ten seconds. Nominal time to podium is 255 seconds, with a hard 270-second cap. Results stay available for review.

Everyone plays all ten frames and carries points forward (150 possible). Finalists rank first as a group, then semifinal exits, then qualification exits. Placement players compete with others in their group. Disconnects retain earned points and miss unattended throws. Reopen the same tab or refresh to resume. An empty room expires after two minutes. An online player inherits host permissions. A rematch uses connected players and fills spare slots from spectators in join order.

## Architecture and verification

Express serves Vite's React build. Socket.IO transports commands and snapshots. Zod checks command shapes. The server owns room phases, time and scores. Worker threads run fixed-step Rapier and return a sampled replay to the shooter. Three.js loads on demand. Geometry and wood grain are generated in code. The landing art was generated for this project. Fonts are local Fontsource packages, with Lucide icons.

```sh
pnpm test
pnpm install:browsers
pnpm e2e
pnpm load
```

Use an isolated test database or unset DATABASE_URL during testing. Vitest uses real loopback sockets and shortened timers. Playwright starts the production build on port 3210, so rebuild after web edits. Screenshots go to output/review. The load script runs one simultaneous frame in three rooms with 116 WebSocket clients. It measures shot acknowledgements including queue time and replay delivery. A local run accepted 219 shots with zero errors, p50 25 ms and p95 192 ms. This is a burst measurement on one machine, not a hosting capacity guarantee.

## Render

Push the repository to a Git provider and create a Render Blueprint from render.yaml. Review the paid web service and database plans before applying. The Docker service runs the migration before deploy. Keep one instance because live rooms are process-local. Check /health, then use two browsers to join from the public origin. Set PUBLIC_ORIGIN if the proxy rewrites the host. For standalone Docker, build with `docker build -t strike-league .` and run with `docker run --rm -p 3000:3000 strike-league` for memory mode.

## Limits

Restarts clear active rooms. Recorded results survive with PostgreSQL, but failed writes are logged without retry. No accounts, permanent identity, private leaderboard or anti-bot guarantees. Snapshots grow with the field. Re-test on the target CPU, network and real phones before a large event. Requires WebGL 2. Automated browser coverage uses Chromium and phone emulation. Actual Safari, Android hardware, Render and Docker runtime still need validation. See INTERVIEW.md for the reasoning.
