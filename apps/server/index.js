import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { install } from "./rooms.js";
import { results } from "./db.js";
const app = express();
app.disable("x-powered-by");
const http = createServer(app);
const allowedOrigins = (process.env.PUBLIC_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const io = new Server(http, {
  maxHttpBufferSize: 4096,
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
  },
  allowRequest: (req, cb) =>
    cb(
      null,
      !req.headers.origin ||
      allowedOrigins.includes(req.headers.origin) ||
      ["http://", "https://"].some(
        (s) => req.headers.origin === s + req.headers.host,
      ),
    ),
});
install(io);
app.get("/health", (_, res) => res.json({ ok: true }));
app.get("/history", async (_, res) => res.json(await results()));
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: "apps/web",
    configFile: "vite.config.js",
    server: { middlewareMode: true, hmr: { server: http } },
  });
  app.use(vite.middlewares);
} else app.use(express.static("apps/web/dist"));
http.listen(process.env.PORT || 3000, () =>
  console.log("Listening on", http.address().port),
);
