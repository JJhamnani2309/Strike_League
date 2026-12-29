import { randomInt, randomBytes, randomUUID } from "node:crypto";
import { events, modes, standard } from "../../packages/shared/protocol.js";
import {
  advance,
  ranks,
  score,
  stages,
} from "../../packages/game-core/rules.js";
import { rack } from "../../packages/bowling-engine/rack.js";
import { save } from "./db.js";
import { pool } from "./pool.js";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generate = () =>
  Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(
    "",
  );
const stats = () => ({
  points: 0,
  first: 0,
  strikes: 0,
  spares: 0,
  group: 0,
  balls: [],
  done: false,
  requested: false,
});
function check(ok, message = "Action unavailable") {
  if (!ok) throw Error(message);
}
export function install(io, { scale = 1, ttl = 120000, engine = pool() } = {}) {
  const rooms = new Map();
  const active = (r) => r.players.filter((p) => !p.spectator);
  function send(r) {
    const { code, mode, host, phase, turn, frame, count, end, stage } = r;
    const players = r.players.map(
      ({ token, socket, pins, pending, seen, until, watching, ...p }) => ({
        ...p,
        online: !!socket,
        busy: !!pending,
      }),
    );
    io.to(code).emit("state", {
      code,
      mode,
      host,
      phase,
      turn,
      frame,
      count,
      end,
      stage,
      players,
      now: Date.now(),
    });
    r.dirty = false;
  }
  function phase(r, name, ms) {
    for (const player of r.players) player.watching = null;
    r.phase = name;
    r.end = ms ? Date.now() + ms * scale : 0;
    r.turn = randomUUID();
    r.dirty = true;
  }
  function frame(r) {
    const [, count, ms] =
      r.mode === "office"
        ? stages[r.stage]
        : ["", standard.frames, standard.frameMs];
    r.frame++;
    r.count = count;
    for (const p of active(r))
      Object.assign(p, {
        done: false,
        balls: [],
        pending: null,
        pins: rack,
        until: 0,
      });
    phase(r, "play", Math.min(ms, (r.limit - Date.now()) / scale));
  }
  function finish(r) {
    phase(r, "results", 0);
    const ranking = ranks(r.players).map(
      ({ rank, name, avatar, points, strikes, spares, team, group }) => ({
        rank,
        name,
        avatar,
        points,
        strikes,
        spares,
        team,
        group,
      }),
    );
    save({ id: r.match, mode: r.mode, ranking }).catch((e) =>
      console.error("Result storage failed", e.message),
    );
  }
  function tick(r, now) {
    if (!r.players.some((p) => p.socket)) {
      if (now - r.last > ttl) {
        rooms.delete(r.code);
        return;
      }
    } else r.last = now;
    if (r.phase === "lobby") {
      const oldSize = r.players.length;
      r.players = r.players.filter((p) => p.socket || now - p.left < ttl);
      if (oldSize !== r.players.length) r.dirty = true;
    } else if (r.phase !== "results") {
      const players = active(r);
      const expired = now >= r.end;
      if (now >= r.limit) finish(r);
      else if (r.phase !== "play") {
        if (expired) frame(r);
      } else if (expired || players.every((p) => p.done && now >= p.until)) {
        if (players.some((p) => p.pending) && now < r.end + 1000) return;
        for (const p of players) p.pending = null;
        if (r.frame < r.count) frame(r);
        else if (r.mode === "office" && r.stage < 2) {
          advance(players, r.stage++);
          r.frame = 0;
          phase(r, "reveal", 10000);
        } else finish(r);
      }
    }
    if (r.dirty) send(r);
  }
  const timer = setInterval(() => {
    for (const r of rooms.values()) tick(r, Date.now());
  }, 50);
  io.on("connection", (socket) => {
    let r,
      p,
      windowStart = 0,
      calls = 0;
    function detach(leave = false) {
      if (!p || p.socket !== socket) return;
      socket.leave(r.code);
      p.socket = null;
      p.left = Date.now();
      p.watching = null;
      if (leave && (r.phase === "lobby" || p.spectator))
        r.players = r.players.filter((v) => v !== p);
      if (r.host === p.id)
        r.host = r.players.find((v) => v.socket && !v.spectator)?.id;
      if (leave && p.id === r.owner) r.owner = r.host;
      if (!r.players.length) rooms.delete(r.code);
      else r.dirty = true;
      r = p = null;
    }
    socket.on("disconnect", () => detach());
    async function handle(event, d) {
      if (["join", "resume", "create"].includes(event)) {
        check(!p, "Already in a room");
        if (event === "create") {
          check(rooms.size < 200, "Too many rooms");
          let code = generate();
          while (rooms.has(code)) code = generate();
          r = { code, mode: d.mode, players: [], last: Date.now(), stage: 0 };
          phase(r, "lobby", 0);
          rooms.set(code, r);
        } else r = rooms.get(d.code);
        check(r, "Room expired or code incorrect");
        if (event === "resume") {
          const found = r.players.find((v) => v.token === d.token);
          check(found, "Session expired");
          if (found.socket) {
            const old = found.socket;
            found.socket = null;
            old.disconnect(true);
          }
          p = found;
        } else {
          const spectator = r.phase !== "lobby";
          check(
            r.players.length <
              (spectator ? modes[r.mode][2] + 16 : modes[r.mode][2]),
            "Room full",
          );
          p = {
            id: randomUUID(),
            token: randomBytes(24).toString("hex"),
            name: d.name,
            avatar: d.avatar,
            ready: false,
            spectator,
            seen: new Set(),
            pins: rack,
            ...stats(),
          };
          r.players.push(p);
        }
        p.socket = socket;
        // A disconnect delegates control, but the room creator can reclaim it
        // by proving their identity with the original rejoin token.
        if (event === "create") r.owner = p.id;
        if (p.id === r.owner || (!r.host && !p.spectator)) r.host = p.id;
        socket.join(r.code);
        r.dirty = true;
        return { id: p.id, code: r.code, token: p.token, pins: p.pins };
      }
      check(p && p.socket === socket, "Join first");
      if (event === "requestRematch") {
        check(r.phase === "results" && r.turn === d.turn && p.id !== r.host);
        p.requested = d.requested;
        r.dirty = true;
        return;
      }
      if (event === "watch") {
        check(
          r.phase === "play" && r.turn === d.turn && (p.done || p.spectator),
        );
        if (!d.target) {
          p.watching = null;
          return;
        }
        const target = r.players.find(
          (v) => v.id === d.target && v !== p && !v.spectator && v.socket,
        );
        if (!target) return { unavailable: true };
        p.watching = target.id;
        return { pins: target.pins };
      }
      if (event === "sync") {
        r.dirty = true;
        p.needsRack = !!p.pending;
        return { turn: r.turn, pins: p.pins };
      }
      if (event === "leave") {
        detach(true);
        return;
      }
      if (event === "ready") {
        check(r.phase === "lobby");
        p.ready = d;
        r.dirty = true;
        return;
      }
      if (event === "start" || event === "rematch") {
        check(
          p.id === r.host && d === r.turn,
          "Only the current host can do that",
        );
        if (event === "rematch") {
          check(r.phase === "results");
          r.players = r.players
            .filter((v) => v.socket)
            .sort((a, b) => Number(b.id === r.host) - Number(a.id === r.host))
            .slice(0, modes[r.mode][2]);
          for (const v of io.sockets.adapter.rooms.get(r.code) ?? [])
            if (!r.players.some((q) => q.socket.id === v)) {
              const s = io.sockets.sockets.get(v);
              s?.emit("removed");
              s?.disconnect(true);
            }
          for (const v of r.players)
            Object.assign(v, stats(), { ready: v.requested, spectator: false });
          phase(r, "lobby", 0);
          if (
            !["duel", "practice"].includes(r.mode) ||
            r.players.length < modes[r.mode][1]
          )
            return;
        } else check(r.phase === "lobby");
        const playing = r.players.filter((v) => v.socket);
        check(
          playing.length >= modes[r.mode][1] &&
            playing.every(
              (v) => v.id === r.host || v.ready || event === "rematch",
            ),
          "Waiting for ready players",
        );
        r.players = playing;
        playing.forEach((v, i) => {
          Object.assign(v, stats(), { team: i % 2 });
          v.seen.clear();
        });
        r.stage = r.frame = 0;
        r.match = randomUUID();
        r.limit =
          Date.now() +
          (r.mode === "office" ? 270000 : standard.limitMs) * scale;
        phase(r, "intro", r.mode === "office" ? 10000 : 3000);
        return;
      }
      const room = r,
        player = p;
      check(
        !p.spectator &&
          r.phase === "play" &&
          d.frame === r.frame &&
          d.turn === r.turn &&
          Date.now() < r.end,
        "Frame closed",
      );
      check(!p.seen.has(d.id), "Duplicate shot");
      check(
        !p.done &&
          !p.pending &&
          Date.now() >= p.until &&
          d.attempt === p.balls.length,
        "Wait for your lane",
      );
      p.pending = d.id;
      p.seen.add(d.id);
      const before = p.pins;
      let result;
      try {
        result = await engine.run(d, before);
      } finally {
        if (player.pending === d.id) player.pending = null;
      }
      check(
        room.turn === d.turn && rooms.get(room.code) === room,
        "Frame closed",
      );
      const { standing, frames, gutter } = result;
      const n = before.length - standing.length;
      player.pins = standing;
      if (!player.balls.length) player.first += n;
      player.balls.push(n);
      const { strike, spare, points } = score(...player.balls);
      player.points +=
        points - (player.balls.length === 2 ? player.balls[0] : 0);
      player.strikes += Number(strike);
      player.spares += Number(spare);
      player.done = strike || player.balls.length === 2;
      const duration = Math.ceil(
        ((frames.length / (7 * (before.length + 1))) * 1000) / 30,
      );
      player.until = Date.now() + duration * scale;
      if (player.socket !== socket || player.needsRack)
        player.socket?.emit("rack", { turn: room.turn, pins: standing });
      // Send each sampled throw only to people currently watching this lane.
      for (const viewer of room.players) {
        if (viewer.watching === player.id && viewer.socket) {
          viewer.socket.emit("laneReplay", {
            turn: room.turn,
            target: player.id,
            before,
            standing,
            frames: Buffer.from(frames.buffer),
            duration,
          });
        }
      }
      player.needsRack = false;
      room.dirty = true;
      return {
        standing,
        frames: Buffer.from(frames.buffer),
        duration,
        n,
        gutter,
        strike,
        spare,
      };
    }
    for (const [event, schema] of Object.entries(events))
      socket.on(event, (data, ack) => {
        if (typeof ack !== "function") return;
        if (Date.now() - windowStart > 1000) {
          calls = 0;
          windowStart = Date.now();
        }
        if (++calls > 25) return ack({ error: "Slow down" });
        const parsed = schema.safeParse(data);
        if (!parsed.success) return ack({ error: "Invalid input" });
        handle(event, parsed.data)
          .then((value) => ack(value ?? {}))
          .catch((e) => ack({ error: e.message }));
      });
  });
  return {
    rooms,
    close() {
      clearInterval(timer);
      engine.close();
    },
  };
}
