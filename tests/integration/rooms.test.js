import { test, expect } from "vitest";
import { setup, shot, sleep } from "../clients.js";
test("duel, host migration, resume, validation, simultaneous shots, rematch, cleanup", async () => {
  const env = await setup({ scale: 0.1, ttl: 300 });
  try {
    const [a, b] = await env.group("duel", 2);
    const { code, token } = a.info;
    a.disconnect();
    await b.wait((r) => r.host === b.info.id);
    const c = await env.connect();
    expect((await c.cmd("resume", { code, token })).id).toBe(a.info.id);
    await b.wait((r) => r.host === a.info.id);
    await b.cmd("ready", true);
    await c.cmd("start", b.room.turn);
    await Promise.all([b, c].map((s) => s.wait((r) => r.phase === "play")));
    expect((await b.cmd("shot", shot(b, 1))).error).toBeTruthy();
    expect(
      (await c.cmd("shot", { ...shot(c), points: 75 })).error,
    ).toBeTruthy();
    expect(b.room.count).toBe(10);
    expect((await b.cmd("shot", { ...shot(b), frame: 11 })).error).toBeTruthy();
    const d = shot(b);
    const [one, two, dup] = await Promise.all([
      b.cmd("shot", d),
      c.cmd("shot", shot(c)),
      b.cmd("shot", d),
    ]);
    expect(dup.error).toBeTruthy();
    expect(one.strike && two.strike).toBe(true);
    await b.wait((r) => r.frame === 2);
    expect((await b.cmd("shot", d)).error).toBeTruthy();
    for (let i = 2; i <= 10; i++) {
      await Promise.all(
        [b, c].map(async (s) => {
          await s.wait((r) => r.frame === i);
          await s.cmd("shot", shot(s));
        }),
      );
    }
    await b.wait((r) => r.phase === "results");
    expect(b.room.players.map((p) => p.points)).toEqual([150, 150]);
    await c.cmd("rematch", b.room.turn);
    await b.wait((r) => r.phase === "intro");
    b.close();
    c.close();
    await sleep(500);
    expect(env.rooms.size).toBe(0);
  } finally {
    await env.close();
  }
}, 20000);
test("office deadlines advance through all rounds with spectator", async () => {
  const env = await setup({ scale: 0.01 });
  try {
    const [h, guest] = await env.group("office", 7);
    await h.cmd("start", h.room.turn);
    await h.wait((r) => r.phase === "play");
    const s = await env.connect();
    await s.cmd("join", { code: h.info.code, name: "Watching", avatar: 0 });
    await s.wait((r) => r.players?.length === 8);
    expect(s.room.players.at(-1).spectator).toBe(true);
    expect((await s.cmd("shot", shot(s))).error).toBeTruthy();
    await s.wait((r) => r.phase === "results");
    expect(s.room.stage).toBe(2);
    const turn = s.room.turn;
    h.disconnect();
    await guest.wait((r) => r.host === guest.info.id);
    const original = await env.connect();
    const { code, token } = h.info;
    await original.cmd("resume", { code, token });
    await guest.wait((r) => r.host === h.info.id);
    await original.wait((r) => r.phase === "results");
    expect(
      await guest.cmd("requestRematch", { turn, requested: true }),
    ).toEqual({});
    await original.wait((r) => r.players.some((p) => p.requested));
    expect((await guest.cmd("rematch", turn)).error).toBeTruthy();
    await original.cmd("rematch", turn);
    await guest.wait((r) => r.phase === "lobby");
    expect(guest.room.players.find((p) => p.id === guest.info.id).ready).toBe(
      true,
    );
    expect(guest.room.players.some((p) => p.requested)).toBe(false);
  } finally {
    await env.close();
  }
}, 10000);
test("four concurrent doubles players and two-ball score", async () => {
  const env = await setup({ scale: 0.15 });
  try {
    const clients = await env.group("doubles", 4),
      h = clients[0];
    await h.cmd("start", h.room.turn);
    await Promise.all(
      clients.map(async (s) => {
        await s.wait((r) => r.phase === "play");
        const a = await s.cmd("shot", shot(s, 0));
        expect(a.n).toBe(6);
        await sleep(a.duration * 0.15 + 100);
        const b = await s.cmd("shot", { ...shot(s, 0.49), attempt: 1, aim: 1 });
        expect(b.gutter).toBe(true);
      }),
    );
    await h.wait((r) => r.frame === 2);
    expect(h.room.players.map((p) => [p.team, p.points])).toEqual([
      [0, 6],
      [1, 6],
      [0, 6],
      [1, 6],
    ]);
  } finally {
    await env.close();
  }
}, 12000);
test("quick room enforces permissions, credentials and capacity", async () => {
  const env = await setup();
  try {
    const [host, guest] = await env.group("quick", 8);
    const outsider = await env.connect();
    const code = host.info.code;
    expect(
      (await outsider.cmd("join", { name: "Extra", avatar: 1, code })).error,
    ).toBe("Room full");
    expect(
      (await outsider.cmd("resume", { code, token: "a".repeat(48) })).error,
    ).toBeTruthy();
    expect(JSON.stringify(host.room)).not.toContain(guest.info.token);
    expect((await guest.cmd("start", host.room.turn)).error).toBeTruthy();
    await guest.cmd("ready", false);
    expect((await host.cmd("start", host.room.turn)).error).toBeTruthy();
  } finally {
    await env.close();
  }
});
