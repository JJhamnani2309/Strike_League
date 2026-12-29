# Explaining Strike League

## A 60-second demo

Open two independent browsers. Create a Duel, scan the QR or type the six-character code, ready up and start. Throw at the edge to show that a gutter leaves all ten pins. Refresh the guest tab. Show the same standings and throw again. For a quick solo demo, tap Practice. On a fresh lane try two steps to the right and Bowl to hit the pocket.

## Follow one throw

1. React handles the screens. Zustand holds the latest room snapshot, connection status and guest identity. Tailwind and CSS adapt the layout. Motion animates changes in rank and introductions. Vite bundles the ES modules and splits the lane from the home screen.
2. Lane.jsx maps pointer distances to a normalized shot. A ref holds fast-moving input and playback data. The ball starts moving while the server works. Pressing Bowl sends the same kind of command as a gesture.
3. Socket.IO sends the command to Node. Express shares that HTTP server for pages, health checks and history. The Socket.IO handler checks a strict Zod schema, the current room and player, turn UUID, frame number, attempt, shot ID and deadline. There is no accepted score field. The server marks a throw pending before awaiting the worker. A repeat cannot apply the score twice.
4. Rapier creates a world with gravity, a lane collider, a spinning sphere and compound pin bodies. The sphere uses continuous collision detection. A narrow base lets a pin tip, while the wider belly transfers momentum to neighbors. Crossing the gutter removes the ball from contact. A simulation step is 1/120 second. The loop checks for quiet standing pins and stops within 540 steps.
5. The engine checks tilt, height and lane position. It returns surviving pin IDs and poses. The count before minus the count after is the number down. Only survivors enter the second simulation. For example, seven then three scores 7 initially, then adds 6 to finish at 13. The spare bonus is included only once.
6. The server sends sampled positions and quaternions to the shooter as binary data. Three.js interpolates them. No second scoring simulation runs on the phone. All players receive coalesced room snapshots when state changes. The clock uses a server timestamp and deadline. Local clock changes cannot authorize more shots.
7. On completion Drizzle writes a ranked JSON snapshot to PostgreSQL using a unique match ID. This favors simple retrieval over complex per-player analytics. A guest name is not a durable identity.

## Interview questions

**Why worker threads?** Physics is CPU work. A promise alone would still block the JavaScript event loop. Up to six workers process independent throws. The queue is capped at 512 waiting jobs. A stale result cannot update the next turn.

**What survives disconnection?** The server keeps player IDs separate from transient socket IDs. Each guest gets a 24-byte random bearer secret stored in sessionStorage. A successful resume replaces the old connection, restores the remaining rack and receives the latest state. The secret is omitted from broadcasts. Clearing the tab session or restarting the server loses access.

**Can a player cheat?** Sending 75 points fails schema validation. The server rejects duplicate and late commands and rate-limits each socket. This cannot prove a human made the gesture. A script can repeat a known good aim. Production hardening could include event authentication, edge rate limits and monitoring. Never log the resume secret.

**Why simultaneous tournament rounds?** A hundred sequential turns would take too long. Everyone plays independently under shared deadlines. Ranking uses points, strikes, spares and first-ball pins. Equal ranks at a cut stay together. Placement brackets preserve earlier advancement while keeping every player active.

**Where is the scaling limit?** Worker throughput, full standings broadcasts and network latency. A full snapshot sent to every player grows quadratically in aggregate. Measure p95 shot time and event-loop delay with pnpm load before changing the design. For multiple servers, assign each room to one owner, route connections to that owner and add durable recovery. A broadcast adapter alone cannot synchronize competing physics owners.

**How would you debug a complaint?** Reproduce the frame with the same remaining pins and normalized input. Compare the engine result with the scoreboard and replay. Inspect the browser screenshots, server timing and render cost independently. Vitest checks rules and sockets. Playwright checks real browser interactions. Neither substitutes for target-device profiling.
