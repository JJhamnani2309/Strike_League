import { setup, shot, sleep } from "../clients.js";
import { monitorEventLoopDelay } from "node:perf_hooks";
const env = await setup();
const lag = monitorEventLoopDelay();
try {
  const groups = await Promise.all([
    env.group("office", 100),
    env.group("quick", 8),
    env.group("quick", 8),
  ]);
  const clients = groups.flat();
  await groups[0][0].cmd("start", groups[0][0].room.turn);
  await sleep(7000);
  for (const [h] of groups.slice(1)) await h.cmd("start", h.room.turn);
  await Promise.all(clients.map((s) => s.wait((r) => r.phase === "play")));
  lag.enable();
  const started = performance.now();
  const latencies = [];
  let errors = 0;
  await Promise.all(
    clients.map(async (s, i) => {
      await sleep((i * 137) % 1200);
      for (let attempt = 0; attempt < 2; attempt++) {
        const t = performance.now();
        const result = await s.cmd("shot", {
          ...shot(s, (((i * 7 + attempt * 3) % 19) - 9) * 0.043),
          attempt,
        });
        if (result.error) {
          errors++;
          break;
        }
        latencies.push(performance.now() - t);
        if (result.strike || attempt) break;
        await sleep(result.duration + 150);
      }
    }),
  );
  latencies.sort((a, b) => a - b);
  const pct = (q) => Math.round(latencies[Math.floor(latencies.length * q)]);
  console.log({
    rooms: groups.length,
    clients: clients.length,
    accepted: latencies.length,
    errors,
    p50: pct(0.5),
    p95: pct(0.95),
    max: Math.round(latencies.at(-1)),
    elapsedMs: Math.round(performance.now() - started),
    loopP99ms: lag.percentile(99) / 1e6,
  });
} finally {
  lag.disable();
  await env.close();
}
