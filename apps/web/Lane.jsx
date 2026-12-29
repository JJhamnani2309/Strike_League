import React, { useRef, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { rack } from "../../packages/bowling-engine/rack.js";
import { scene } from "./scene.js";
import { sound, rollSound, impactSound } from "./audio.js";
import { command, set, socket, beginShot, finishShot } from "./store.js";
const clamp = (v, n = 1) => Math.max(-n, Math.min(n, v));
function uuid() {
  const a = crypto.getRandomValues(new Uint8Array(16));
  a[6] = 64 | (a[6] & 15);
  a[8] = 128 | (a[8] & 63);
  return [...a]
    .map(
      (v, i) =>
        ([4, 6, 8, 10].includes(i) ? "-" : "") +
        v.toString(16).padStart(2, "0"),
    )
    .join("");
}
export default function Lane({ me, r, user }) {
  const el = useRef(),
    s = useRef({ present: user.pins, x: 0, aim: 0 }).current;
  const [message, show] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    try {
      return scene(el.current, s);
    } catch {
      set({ error: "Enable WebGL 2 and reload to see the lane." });
    }
  }, []);
  useEffect(() => {
    Object.assign(s, {
      turn: r.turn,
      present: me.spectator ? [] : me.balls.length ? user.pins : rack,
      // Everyone gets the same starting position for each frame.
      x:
        [0, 0.1, -0.1, 0.15, -0.05, -0.15, 0.05, 0.1, -0.1, 0][r.frame - 1] ??
        0,
      aim: 0,
      waiting: 0,
      replay: null,
      locked: me.done || me.spectator,
      drag: null,
    });
    show("");
    wait(false);
    return () => {
      s.stopRoll?.();
      s.stopHit?.();
      finishShot();
      clearTimeout(s.network);
      clearTimeout(s.timer);
      clearTimeout(s.label);
      s.turn = null;
    };
  }, [r.turn, user]);
  const watching = me.spectator || (me.done && !busy);
  function move(delta) {
    if (!busy && !me.done) s.x = clamp(s.x + delta, 0.49);
  }
  async function fire(aim = 0, power = 0.8, spin = 0) {
    if (s.waiting || s.replay || busy || me.done) return;
    sound();
    wait(true);
    s.waiting = performance.now();
    beginShot();
    s.speed = 6 + 6 * power;
    s.stopRoll = rollSound(s.speed);
    s.direction = aim;
    const released = s.waiting;
    s.network = setTimeout(() => show("Syncing lane…"), 550);
    const result = await command("shot", {
      id: uuid(),
      frame: r.frame,
      turn: r.turn,
      attempt: me.balls.length,
      x: s.x,
      aim,
      power,
      spin,
    });
    if (s.turn !== r.turn || s.waiting !== released) return;
    clearTimeout(s.network);
    show("");
    s.waiting = 0;
    s.aim = 0;
    if (result.error) {
      s.stopRoll?.();
      finishShot();
      wait(false);
      return;
    }
    const { standing, duration, gutter, strike, spare, n } = result;
    s.replay = {
      before: s.present,
      frames: new Float32Array(result.frames),
      start:
        performance.now() -
        Math.min(performance.now() - released, 5000 / s.speed),
      duration,
    };
    s.stopHit = impactSound(s.replay, standing.length);
    s.present = standing;
    s.locked = strike || me.balls.length === 1;
    s.label = setTimeout(
      () => {
        show(
          strike
            ? "STRIKE! +15"
            : spare
              ? "SPARE! +3 bonus"
              : gutter
                ? "Gutter ball"
                : n + " pins down",
        );
        if (strike || spare || gutter)
          sound(strike ? "strike" : spare ? "spare" : "gutter");
      },
      Math.max(0, duration - 520),
    );
    s.timer = setTimeout(() => {
      s.replay = null;
      finishShot();
      wait(false);
      show("");
      s.x = 0;
    }, duration + 60);
  }
  useEffect(() => {
    if (watching) return;
    function key(e) {
      if (e.defaultPrevented || hold.current?.ball) return;
      if (e.target.tagName === "BUTTON" && e.key === "Enter") return;
      if (e.key === "ArrowLeft") move(-0.025);
      if (e.key === "ArrowRight") move(0.025);
      if (e.key === "Enter") fire();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function drag(e, release = false) {
    const d = s.drag;
    if (!d || busy || me.done) return;
    const dx = (e.clientX - d.x) / Math.min(innerWidth, innerHeight),
      dy = (d.y - e.clientY) / innerHeight;
    if (dy >= 0.08 && dy < 0.15) d.mid = (dx - d.offset) * 1.8;
    if (dy < 0.035 && !d.rolling) {
      s.x = clamp(d.start + dx * 1.4, 0.49);
      d.offset = dx;
    } else {
      d.rolling = true;
      s.aim = clamp((dx - d.offset) * 1.8);
    }
    if (release) {
      s.drag = null;
      if (dy > 0.08)
        fire(
          s.aim,
          Math.max(
            0,
            Math.min(
              1,
              dy * 1.55 + (dy * 240) / Math.max(60, performance.now() - d.t),
            ),
          ),
          clamp(d.mid === undefined ? 0 : (s.aim * (0.11 / dy) - d.mid) * 4),
        );
      else s.aim = 0;
    }
  }
  const charge = useCharge(busy || me.done || watching, fire, r.turn);
  const { hold, cancel, start, release, meter } = charge;
  if (watching)
    return (
      <>
        <div className="lane" ref={el} />
        <Watch key={r.turn} room={r} me={me} sceneState={s} />
      </>
    );
  return (
    <>
      <div
        ref={el}
        className="lane"
        onPointerDown={(e) => {
          if (
            e.isPrimary &&
            e.button === 0 &&
            !busy &&
            !me.done &&
            !hold.current
          ) {
            el.current.setPointerCapture(e.pointerId);
            if (e.pointerType === "mouse" && s.hitsBall?.(e)) {
              e.preventDefault();
              el.current.style.cursor = "grabbing";
              start(e.pointerId, e.clientX, true);
              return;
            }
            s.drag = {
              x: e.clientX,
              y: e.clientY,
              start: s.x,
              t: performance.now(),
              offset: 0,
            };
          }
        }}
        onPointerMove={(e) => {
          if (hold.current?.ball && hold.current.id === e.pointerId) {
            hold.current.dx = e.clientX - hold.current.x;
            return;
          }
          if (e.pointerType === "mouse")
            e.currentTarget.style.cursor = s.hitsBall?.(e) ? "grab" : "";
          drag(e);
        }}
        onPointerUp={(e) => {
          e.currentTarget.style.cursor = "";
          if (hold.current?.ball && hold.current.id === e.pointerId) {
            hold.current.dx = e.clientX - hold.current.x;
            release(e.pointerId);
          } else drag(e, true);
        }}
        onLostPointerCapture={(e) => {
          e.currentTarget.style.cursor = "";
          if (hold.current?.ball && hold.current.id === e.pointerId) cancel();
        }}
        onPointerCancel={() => {
          cancel();
          s.drag = null;
          s.aim = 0;
        }}
      />
      <div
        className={"notice " + (message ? "celebrate" : "")}
        aria-live="polite"
      >
        {message ||
          (busy
            ? "Rolling…"
            : me.done
              ? "Frame complete · Waiting for others"
              : me.balls.length
                ? me.balls[0] + " down · Ball 2"
                : matchMedia("(pointer:fine)").matches
                  ? "Hold the ball · Drag sideways for spin"
                  : "Hold Bowl for power · Slide for spin")}
      </div>
      <div className="controls">
        <button
          disabled={busy || me.done}
          aria-label="Aim left"
          onClick={() => move(-0.025)}
        >
          <ChevronLeft />
        </button>
        <Release
          charge={charge}
          disabled={busy || me.done}
          fire={fire}
          attempt={Math.min(2, me.balls.length + 1)}
        />
        <button
          disabled={busy || me.done}
          aria-label="Aim right"
          onClick={() => move(0.025)}
        >
          <ChevronRight />
        </button>
      </div>
    </>
  );
}

// Reuse the bowler's renderer. Live racks and throws come from the server.
function Watch({ room, me, sceneState: s }) {
  const [choice, choose] = useState(null);
  const [playing, play] = useState(null);
  const others = room.players.filter(
    (p) => p.id !== me.id && !p.spectator && p.online,
  );
  const eligible = others.filter((p) => !p.done || p.id === playing);
  const target = eligible.find((p) => p.id === choice) ?? eligible[0];
  const id = target?.id;
  useEffect(() => {
    let stopRoll, stopHit;
    let active = true,
      timer;
    s.locked = true;
    s.replay = null;
    s.present = [];
    if (!id) return;
    function receive(data) {
      if (data.turn !== room.turn || data.target !== id) return;
      s.present = data.standing;
      s.replay = {
        before: data.before,
        frames: new Float32Array(data.frames),
        start: performance.now(),
        duration: data.duration,
      };
      const stride = 7 * (data.before.length + 1);
      const speed = (s.replay.frames[2] - s.replay.frames[stride + 2]) * 30;
      stopRoll = rollSound(Math.max(6, speed), 0.65);
      stopHit = impactSound(s.replay, data.standing.length, 0.65);
      play(id);
      clearTimeout(timer);
      timer = setTimeout(() => play(null), data.duration);
    }
    socket.on("laneReplay", receive);
    command("watch", { turn: room.turn, target: id }).then((data) => {
      if (active && data.pins && !s.replay) s.present = data.pins;
    });
    return () => {
      active = false;
      stopRoll?.();
      stopHit?.();
      clearTimeout(timer);
      socket.off("laneReplay", receive);
      s.replay = null;
    };
  }, [id, room.turn, s]);
  if (!target)
    return <div className="notice">Frame complete · Next up shortly</div>;
  const step = (delta) => {
    play(null);
    choose(
      eligible[
        (eligible.indexOf(target) + delta + eligible.length) % eligible.length
      ].id,
    );
  };
  return (
    <div className="controls watching">
      {eligible.length > 1 && (
        <button aria-label="Previous lane" onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
      )}
      <div className="watchInfo">
        <small>
          {playing === id ? "LIVE THROW" : "WATCHING"} · {target.points} PTS
        </small>
        <b>{target.name}</b>
        <span>
          {playing === id
            ? "Rolling…"
            : target.balls.length
              ? target.balls[0] + " down · Ball 2"
              : "Aiming · Ball 1"}
        </span>
      </div>
      {eligible.length > 1 && (
        <button aria-label="Next lane" onClick={() => step(1)}>
          <ChevronRight />
        </button>
      )}
    </div>
  );
}

// A tap is the quick throw. A deliberate hold turns the same button into
// a release control. Measure from the press so either thumb can start anywhere.
function useCharge(disabled, fire, turn) {
  const hold = useRef(null);
  const [meter, display] = useState(null);
  function read() {
    const h = hold.current;
    const elapsed = performance.now() - h.start;
    const offset = Math.sign(h.dx) * Math.max(0, Math.abs(h.dx) - 8);
    const hook = clamp(offset / 88);
    const power =
      elapsed < 200 ? 0.8 : Math.min(1, 0.2 + (elapsed - 200) / 1250);
    return { hook, power, elapsed };
  }
  function cancel() {
    if (!hold.current) return;
    clearInterval(hold.current.timer);
    hold.current = null;
    display(null);
  }
  useEffect(() => {
    display(null);
    function escape(e) {
      if (e.key === "Escape") cancel();
    }
    window.addEventListener("keydown", escape);

    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
      clearInterval(hold.current?.timer);
      hold.current = null;
    };
  }, [disabled, turn]);
  function start(id, x, ball = false) {
    if (disabled || hold.current) return;
    hold.current = {
      id,
      x,
      ball,
      dx: 0,
      start: performance.now(),
      timer: setInterval(() => {
        const next = read();
        if (next.elapsed >= 200 || next.hook) display(next);
      }, 32),
    };
  }
  function release(id) {
    if (hold.current?.id !== id) return;
    const { power, hook } = read();
    cancel();
    // Less spin is needed on slow throws because of the longer contact time.
    fire(0, power, hook * (0.11 + 0.29 * power * power));
  }
  return { hold, cancel, release, start, meter };
}
function Release({ charge, disabled, fire, attempt }) {
  const { hold, cancel, release, start, meter } = charge;
  return (
    <>
      {meter && (
        <div className={hold.current?.ball ? "charge fromBall" : "charge"}>
          <svg viewBox="0 0 200 44" aria-hidden="true">
            <path d="M8 38 Q100 -24 192 38" stroke="#383e64" />
            <path
              d="M8 38 Q100 -24 192 38"
              pathLength="100"
              stroke={meter.power === 1 ? "#ffb548" : "#45edff"}
              strokeDasharray={meter.power * 100 + " 100"}
            />
          </svg>
          <strong>{Math.round(meter.power * 100)}%</strong>
          <span>
            {meter.hook === 0
              ? "Straight"
              : (meter.hook < 0 ? "↶ Left" : "Right ↷") +
                " · " +
                Math.round(Math.abs(meter.hook) * 100) +
                "%"}
          </span>
        </div>
      )}
      <button
        className="primary release"
        disabled={disabled}
        aria-label={"Bowl " + attempt + " of 2"}
        title="Hold to charge · Slide sideways to spin"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId);
            start(e.pointerId, e.clientX);
          }
        }}
        onPointerMove={(e) => {
          if (hold.current?.id === e.pointerId)
            hold.current.dx = e.clientX - hold.current.x;
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onLostPointerCapture={(e) => {
          if (hold.current?.id === e.pointerId) cancel();
        }}
        onPointerCancel={cancel}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            cancel();
            return;
          }
          if (e.code === "Space") {
            e.preventDefault();
            if (!e.repeat) start("key", 0);
          }
          if (hold.current && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            hold.current.dx = clamp(
              hold.current.dx + (e.key === "ArrowLeft" ? -24 : 24),
              96,
            );
          }
        }}
        onKeyUp={(e) => {
          if (e.code === "Space") {
            e.preventDefault();
            release("key");
          }
        }}
        onBlur={cancel}
        onClick={(e) => {
          if (!e.detail && !hold.current) fire();
        }}
      >
        {meter ? "Release" : "Bowl　" + attempt + "/2"}
      </button>
    </>
  );
}
