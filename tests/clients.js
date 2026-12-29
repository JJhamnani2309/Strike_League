import { Server } from "socket.io";
import { io } from "socket.io-client";
import { install } from "../apps/server/rooms.js";
import { once } from "node:events";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function setup(opts) {
  const server = new Server();
  server.listen(0);
  const manager = install(server, opts);
  const clients = [];
  async function connect() {
    const s = io("http://127.0.0.1:" + server.httpServer.address().port, {
      transports: ["websocket"],
      forceNew: true,
    });
    clients.push(s);
    s.on("state", (r) => (s.room = r));
    s.cmd = (e, d) => s.timeout(12000).emitWithAck(e, d);
    s.wait = async (fn) => {
      const start = Date.now();
      while (!fn(s.room || {})) {
        if (Date.now() - start > 16000)
          throw Error("Timed out waiting for " + fn);
        await sleep(15);
      }
      return s.room;
    };
    await once(s, "connect");
    return s;
  }
  async function group(mode, count) {
    const sockets = await Promise.all(Array.from({ length: count }, connect));
    const [host, ...others] = sockets;
    const info = await host.cmd("create", { mode, name: "Host", avatar: 0 });
    host.info = info;
    await Promise.all(
      others.map(async (s, i) => {
        s.info = await s.cmd("join", {
          code: info.code,
          name: "Player " + i,
          avatar: i % 8,
        });
        if (s.info.error) throw Error(s.info.error);
        await s.cmd("ready", true);
      }),
    );
    await host.wait((r) => r.players?.length === count);
    return sockets;
  }
  return {
    group,
    connect,
    rooms: manager.rooms,
    async close() {
      clients.forEach((s) => s.close());
      manager.close();
      await server.close();
    },
  };
}
export function shot(s, x = 0.05) {
  return {
    id: crypto.randomUUID(),
    frame: s.room.frame,
    turn: s.room.turn,
    attempt: 0,
    x,
    aim: 0,
    power: 0.8,
    spin: 0,
  };
}
