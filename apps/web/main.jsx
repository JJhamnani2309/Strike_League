import React, { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import {
  Plus,
  Users,
  ArrowRight,
  ArrowLeft,
  Volume2,
  VolumeX,
  CircleHelp,
  Copy,
  Trophy,
  Play,
  Target,
  Zap,
  Swords,
  Medal,
  LogOut,
  X,
  Check,
} from "lucide-react";
import { sound, unlock } from "./audio.js";
import QRCode from "qrcode";
import { modes, avatars } from "../../packages/shared/protocol.js";
import { ranks, teams, stages } from "../../packages/game-core/rules.js";
import { command, remember, clear, set, useGame } from "./store.js";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource-variable/outfit/index.css";
import "./style.css";
const Lane = lazy(() => import("./Lane.jsx"));
const invite = new URLSearchParams(location.search).get("join")?.toUpperCase();
function Brand() {
  return (
    <div className="brand flex items-center gap-2">
      <svg width="46" height="40" viewBox="0 0 52 40" fill="currentColor">
        <path d="M0 13h25v5H6M2 21h28v5H10M9 29h21v4H17" />
        <circle cx="32" cy="20" r="18" />
        <g fill="#070921">
          <circle cx="30" cy="12" r="3" />
          <circle cx="39" cy="13" r="3" />
          <circle cx="33" cy="20" r="3" />
        </g>
      </svg>
      STRIKE <em>LEAGUE</em>
    </div>
  );
}
function Panel({ children, back }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel"
    >
      {back && (
        <button className="link" onClick={back}>
          <ArrowLeft size={18} /> Back
        </button>
      )}
      {children}
    </motion.section>
  );
}
function Guide({ close }) {
  const [i, next] = useState(0);
  const slides = [
    [
      "Line it up",
      "Drag sideways to position the ball. The starting spot changes each frame. Use the arrows for small adjustments and aim just off the head pin.",
    ],
    [
      "Let it fly",
      "Hold the ball with your mouse or hold Bowl to charge. Slide left or right while holding to add spin, then release. A quick tap rolls straight at 80%. You can also swipe up on the lane and curve your swipe.",
    ],
    [
      "Arcade scoring",
      "Each pin is 1 point. Clear ten on ball two for a spare (+3), or on ball one for a strike (+5). Ten frames, 16 seconds each, up to 150 points. The final frame has no extra throws. Everyone bowls together.",
    ],
  ];
  return (
    <div className="overlay">
      <Panel>
        <button
          className="round float-right"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
        <small>HOW TO PLAY · {i + 1} / 3</small>
        <h2>{slides[i][0]}</h2>
        <p>{slides[i][1]}</p>
        <button
          className="primary"
          onClick={() => (i === 2 ? close() : next(i + 1))}
        >
          {i === 2 ? "Got it" : "Next"} <ArrowRight />
        </button>
      </Panel>
    </div>
  );
}
function Home() {
  const [page, go] = useState(invite && location.search ? "join" : "home"),
    [mode, choose] = useState("quick"),
    [code, change] = useState(invite || ""),
    [name, rename] = useState(localStorage.nickname || ""),
    [avatar, pick] = useState(+localStorage.avatar || 0),
    [busy, wait] = useState(false),
    [records, load] = useState([]);
  async function enter() {
    if (busy) return;
    wait(true);
    const guest = { name: name.trim() || "Guest", avatar };
    localStorage.nickname = name;
    localStorage.avatar = avatar;
    const res = await (page === "join"
      ? command("join", { ...guest, code })
      : command("create", { ...guest, mode }));
    if (!res.error) remember(res);
    wait(false);
  }
  if (page === "home")
    return (
      <main className="hero">
        <motion.div
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <small>
            <i /> MULTIPLAYER BOWLING
          </small>
          <h1>
            STRIKE
            <br />
            <em>LEAGUE</em>
          </h1>
          <p>Bring your crew. Own the lanes.</p>
          <div className="actions">
            <button className="primary" onClick={() => go("create")}>
              <Plus />
              Create room
            </button>
            <button className="secondary" onClick={() => go("join")}>
              <Users />
              Join room
            </button>
          </div>
          <button
            className="practice"
            disabled={busy}
            onClick={() => {
              choose("practice");
              go("profile");
            }}
          >
            <Play size={17} fill="currentColor" /> Solo practice{" "}
            <ArrowRight size={18} />
          </button>
        </motion.div>
      </main>
    );
  if (page === "history")
    return (
      <Panel back={() => go("home")}>
        <h2>Recent matches</h2>
        {records.length ? (
          records.map((r) => (
            <details key={r.id}>
              <summary>
                {modes[r.mode][0]} · {r.ranking[0].name}
              </summary>
              {r.ranking.map((p, i) => (
                <div key={i}>
                  #{p.rank} {p.name} · {p.points}
                </div>
              ))}
            </details>
          ))
        ) : (
          <p>No matches yet.</p>
        )}
      </Panel>
    );
  if (page === "create")
    return (
      <Panel back={() => go("home")}>
        <small>CREATE ROOM</small>
        <h2>Choose your mode</h2>
        {["quick", "duel", "doubles", "office"].map((key, i) => {
          const Icon = [Zap, Swords, Users, Trophy][i];
          return (
            <button
              key={key}
              className="mode"
              onClick={() => {
                choose(key);
                go("profile");
              }}
            >
              <Icon />
              <div className="grow">
                {modes[key][0]}
                <span>
                  {
                    [
                      "2–8 players · Free for all",
                      "2 players · Head to head",
                      "4 players · Team scores",
                      "2–128 players · Three stages",
                    ][i]
                  }
                </span>
              </div>
              <ArrowRight />
            </button>
          );
        })}
        <button
          className="link"
          onClick={async () => {
            try {
              load(await (await fetch("/history")).json());
              go("history");
            } catch {
              set({ error: "History unavailable" });
            }
          }}
        >
          <Medal />
          Recent matches
        </button>
      </Panel>
    );
  return (
    <Panel
      back={() =>
        go(page === "join" || mode === "practice" ? "home" : "create")
      }
    >
      <small>{page === "join" ? "JOIN ROOM" : modes[mode][0]}</small>
      <h2>Player setup</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) {
            set({ error: "Enter a nickname to play" });
            return;
          }
          enter();
        }}
      >
        {page === "join" && (
          <label>
            Room code
            <input
              required
              maxLength={6}
              minLength={6}
              value={code}
              onChange={(e) => change(e.target.value.trim().toUpperCase())}
              placeholder="ABC234"
            />
          </label>
        )}
        <label>
          Nickname
          <input
            required
            maxLength={20}
            value={name}
            onChange={(e) => rename(e.target.value)}
            placeholder="Your name"
          />
        </label>
        Choose an avatar
        <div className="avatars">
          {avatars.map((a, i) => (
            <button
              type="button"
              key={a}
              aria-pressed={avatar === i}
              onClick={() => pick(i)}
            >
              {a}
            </button>
          ))}
        </div>
        <button className="primary" disabled={busy}>
          {page === "join"
            ? "Join room"
            : mode === "practice"
              ? "Start practice"
              : "Create room"}
          <ArrowRight />
        </button>
      </form>
    </Panel>
  );
}
function Lobby({ r, me, host }) {
  const [qr, show] = useState(""),
    [copied, copy] = useState(false);
  const link = location.origin + "/?join=" + r.code;
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 2, width: 180 }).then(show);
    if (r.mode === "practice" && host) command("start", r.turn);
  }, []);
  const [title, min, max] = modes[r.mode],
    people = r.players.filter((p) => p.online);
  return (
    <Panel>
      <small>{title}</small>
      <h2>Waiting lobby</h2>
      <div className="flex items-center gap-4 my-4">
        {qr && <img width="104" alt="Join QR code" src={qr} />}
        <div>
          ROOM CODE<h3>{r.code}</h3>
          <button
            className="link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                copy(true);
              } catch {
                prompt("Copy invite", link);
              }
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy invite"}
          </button>
        </div>
      </div>
      <small>
        {people.length} / {max} PLAYERS
      </small>
      <div className="list">
        {r.players.map((p) => (
          <div className="row" key={p.id}>
            {avatars[p.avatar]}
            <b>{p.name}</b>
            {!p.online
              ? "Offline"
              : p.id === r.host
                ? "Host"
                : p.ready
                  ? "Ready"
                  : "Waiting"}
          </div>
        ))}
      </div>
      {host ? (
        <button
          className="primary"
          disabled={
            people.length < min ||
            people.some((p) => p.id !== me.id && !p.ready)
          }
          onClick={() => command("start", r.turn)}
        >
          Start match
        </button>
      ) : (
        <button className="primary" onClick={() => command("ready", !me.ready)}>
          {me.ready ? "Cancel ready" : "Ready up"}
        </button>
      )}
      {host && <center>Minimum {min} · All guests must be ready</center>}
    </Panel>
  );
}
function Board({ r, me }) {
  return (
    <div className="list">
      {ranks(r.players).map((p) => (
        <motion.div
          layout="position"
          className={"row " + (me.id === p.id ? "mine" : "")}
          key={p.id}
        >
          #{p.rank} {avatars[p.avatar]}
          <b>
            {p.name}
            {p.id === me.id ? " (you)" : ""}
            {r.phase === "play" && (
              <span className="lastRoll">
                {!p.online
                  ? "Offline"
                  : p.balls[0] === 10
                    ? "Strike +15"
                    : p.balls.length === 2 && p.balls[0] + p.balls[1] === 10
                      ? "Spare +13"
                      : p.balls.length
                        ? "Pins: " + p.balls.join(" + ")
                        : "Aiming"}
              </span>
            )}
          </b>
          {r.mode === "doubles"
            ? p.team
              ? "B"
              : "A"
            : !p.online
              ? "○"
              : p.done
                ? "✓"
                : ""}
          <strong>{p.points}</strong>
        </motion.div>
      ))}
    </div>
  );
}
function Match({ r, user }) {
  const [now, tick] = useState(Date.now()),
    [board, toggle] = useState(false);
  const offset = useGame((s) => s.offset);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 150);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.ceil((r.end - now - offset) / 1000);
  useEffect(() => {
    if (["intro", "reveal"].includes(r.phase) && seconds > 0 && seconds <= 3)
      sound("tick");
  }, [seconds, r.phase]);
  useEffect(() => {
    if (r.phase === "results") sound("podium");
    if (r.phase === "play") sound("start");
  }, [r.turn]);
  const me = r.players.find((p) => p.id === user.id);
  if (!me) return <p>Joining…</p>;
  const host = r.host === user.id;
  if (r.phase === "lobby") return <Lobby {...{ r, me, host }} />;
  const time = Math.max(0, Math.ceil((r.end - now - offset) / 1000));
  const [a, b] = teams(r.players),
    duo = r.mode === "doubles";
  const title = r.mode === "office" ? stages[r.stage][0] : modes[r.mode][0];
  const sorted = ranks(r.players);
  const leader = sorted[0];
  const requests = r.players.filter(
    (p) => p.online && p.id !== r.host && p.requested,
  );
  const personal = sorted.find((p) => p.id === me.id);
  const sheet = <Board {...{ r, me }} />;
  const combined = duo ? (
    <small>
      TEAM A {a}　·　TEAM B {b}
    </small>
  ) : null;
  if (r.phase === "results")
    return (
      <Panel>
        <motion.div animate={{ rotate: [-12, 12, 0], scale: [0.5, 1.2, 1] }}>
          <Trophy size={52} color="#ffc943" />
        </motion.div>
        <small>FINAL STANDINGS</small>
        <div className="boardMeta">
          Host ·{" "}
          {host
            ? "You"
            : r.players.find((p) => p.id === r.host)?.name || "Offline"}
        </div>
        <h2>
          {duo
            ? a === b
              ? "Team tie"
              : "Team " + (a > b ? "A" : "B") + " wins"
            : r.mode === "practice"
              ? "Practice complete"
              : sorted[1]?.rank === 1
                ? "Shared victory"
                : leader.name + " wins!"}
        </h2>
        {combined}
        {sorted.length > 1 && (
          <div className="podium">
            {sorted.slice(0, 3).map((p) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <span>{avatars[p.avatar]}</span>
                <b>{p.name}</b>
                <strong>#{p.rank}</strong>
              </motion.div>
            ))}
          </div>
        )}
        {sheet}
        {!me.spectator && (
          <p>
            Your game · {me.points} pts · {me.strikes} strikes · {me.spares}{" "}
            spares
          </p>
        )}
        {host ? (
          <button
            className="primary"
            onClick={() => command("rematch", r.turn)}
          >
            Rematch
          </button>
        ) : (
          <button
            className={me.requested ? "secondary" : "primary"}
            onClick={() =>
              command("requestRematch", {
                turn: r.turn,
                requested: !me.requested,
              })
            }
          >
            {me.requested ? "Cancel rematch request" : "Request rematch"}
          </button>
        )}
        <div className="rematchStatus" role="status">
          {host
            ? requests.length > 0 &&
              (requests.length === 1
                ? requests[0].name + " wants a rematch"
                : requests.length + " players want a rematch")
            : me.requested
              ? "Request sent · Waiting for " +
                (r.players.find((p) => p.id === r.host)?.name || "the host")
              : "The host starts the rematch."}
        </div>
      </Panel>
    );
  if (r.phase !== "play")
    return (
      <Panel>
        <small>
          {r.phase === "intro" ? "GET READY" : "ADVANCEMENT"} · {time}s
        </small>
        <h2>{title}</h2>
        {r.mode === "office" && (
          <p>
            {me.group ? "Placement bracket" : "Championship bracket"} ·{" "}
            {stages[r.stage][1]} frames · Scores carry over. Ties at the cut
            advance.
          </p>
        )}
        {r.mode === "office" && (
          <div className="progress">
            {stages.map(([name], i) => (
              <b key={name} className={i === r.stage ? "current" : ""}>
                {name}
              </b>
            ))}
          </div>
        )}
        <motion.h3 initial={{ x: -20 }} animate={{ x: 0 }}>
          {sorted
            .slice(0, 4)
            .map((p) => avatars[p.avatar] + " " + p.name)
            .join(" vs ")}
        </motion.h3>
        {sheet}
      </Panel>
    );
  return (
    <>
      <div className="score">
        <small>
          {title}
          {me.group ? " • Placement" : ""}
        </small>
        <h3>
          {r.frame === r.count
            ? "Final frame"
            : "Frame " + r.frame + " / " + r.count}
          　<em>{time}s</em>
        </h3>
        {combined}
        <button aria-label="Room leaderboard" onClick={() => toggle(!board)}>
          <Trophy size={17} />
          <span className="boardLabel">Live ranks</span>
          {(r.mode === "duel"
            ? sorted
            : personal
              ? [personal, ...sorted.filter((p) => p.id !== me.id)]
              : sorted
          )
            .slice(0, 2)
            .map((p) => (
              <span key={p.id}>
                #{p.rank} {p.name.slice(0, 7)} <b>{p.points}</b>
              </span>
            ))}
        </button>
      </div>
      <aside aria-label="Live standings" className={board ? "expanded" : ""}>
        <div className="boardHead">
          <small>Live leaderboard</small>
          <button aria-label="Close leaderboard" onClick={() => toggle(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="boardMeta">
          Room {r.code} · {sorted.length}{" "}
          {sorted.length === 1 ? "player" : "players"}
        </div>
        {sheet}
        {personal && sorted.length > 1 && r.mode !== "office" && (
          <div className="rankGap" aria-live="polite">
            #{personal.rank} ·{" "}
            {personal.rank === 1
              ? sorted[1].rank === 1
                ? "Tied for first"
                : sorted[1].points === personal.points
                  ? "Ahead on tiebreak"
                  : "Leading by " +
                    (personal.points - sorted[1].points) +
                    " pts"
              : leader.points === personal.points
                ? "Tied on points"
                : leader.points - personal.points + " pts to first"}
          </div>
        )}
      </aside>
      <Suspense fallback={<Panel>Lighting up your lane…</Panel>}>
        <Lane {...{ r, me, user }} />
      </Suspense>
    </>
  );
}
function App() {
  const { room, user, error, muted, online } = useGame(),
    [guide, help] = useState(false);
  const play = room?.phase === "play";
  useEffect(() => {
    if (error) {
      const t = setTimeout(() => set({ error: "" }), 4000);
      return () => clearTimeout(t);
    }
  }, [error]);
  return (
    <MotionConfig reducedMotion="user">
      <div
        onPointerDownCapture={unlock}
        onKeyDownCapture={unlock}
        className={play ? "shell game" : "shell"}
      >
        <header>
          <Brand />
          <div className="flex items-center gap-3">
            {user ? (
              <button
                className="round"
                aria-label="Leave"
                onClick={async () => {
                  if (confirm("Leave this room?")) {
                    await command("leave", null);
                    clear();
                  }
                }}
              >
                <LogOut />
              </button>
            ) : (
              <button className="help" onClick={() => help(true)}>
                <CircleHelp />
                How to play
              </button>
            )}
            <button
              className="round"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => {
                localStorage.mute = muted ? "no" : "yes";
                set({ muted: !muted });
                sound();
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
        </header>
        {user ? (
          room ? (
            <Match r={room} user={user} />
          ) : (
            <Panel>Opening room…</Panel>
          )
        ) : (
          <Home />
        )}
        {!user && (
          <footer>
            <span>
              <i /> {online ? "ONLINE" : "CONNECTING"}
            </span>
            <span>STRIKE LEAGUE　/　ARCADE BOWLING</span>
          </footer>
        )}
        {guide && <Guide close={() => help(false)} />}
        {(error || (!online && user)) && (
          <div role="alert">{error || "Reconnecting…"}</div>
        )}
      </div>
    </MotionConfig>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
