import React, { useRef, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { rack } from "../../packages/bowling-engine/rack.js";
import { scene } from "./scene.js";
import { command, sound, set } from "./store.js";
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
      present: me.balls.length ? user.pins : rack,
      x: 0,
      aim: 0,
      waiting: 0,
      replay: null,
      locked: me.done,
      drag: null,
    });
    show("");
    wait(false);
    return () => {
      clearTimeout(s.timer);
      clearTimeout(s.label);
      s.turn = null;
    };
  }, [r.turn, user]);
  function move(delta) {
    if (!busy && !me.done) s.x = clamp(s.x + delta, 0.49);
  }
  async function fire(aim = 0, power = 0.8, spin = 0) {
    if (s.waiting || s.replay || busy || me.done) return;
    sound();
    wait(true);
    s.waiting = performance.now();
    const released = s.waiting;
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
    if (s.turn !== r.turn) return;
    s.waiting = 0;
    s.aim = 0;
    if (result.error) {
      wait(false);
      return;
    }
    const { standing, duration, gutter, strike, spare, n } = result;
    s.replay = {
      before: s.present,
      frames: new Float32Array(result.frames),
      start: performance.now() - Math.min(performance.now() - released, 60),
      duration,
    };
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
        if (strike || spare) sound(true);
      },
      Math.max(0, duration - 520),
    );
    s.timer = setTimeout(() => {
      s.replay = null;
      wait(false);
      show("");
      s.x = 0;
    }, duration + 60);
  }
  useEffect(() => {
    function key(e) {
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
          Math.min(
            1,
            dy * 1.55 + (dy * 240) / Math.max(60, performance.now() - d.t),
          ),
          clamp(d.mid === undefined ? 0 : (s.aim * (0.11 / dy) - d.mid) * 4),
        );
      else s.aim = 0;
    }
  }
  return (
    <>
      <div
        ref={el}
        className="lane"
        onPointerDown={(e) => {
          if (e.isPrimary && !busy && !me.done) {
            el.current.setPointerCapture(e.pointerId);
            s.drag = {
              x: e.clientX,
              y: e.clientY,
              start: s.x,
              t: performance.now(),
              offset: 0,
            };
          }
        }}
        onPointerMove={(e) => drag(e)}
        onPointerUp={(e) => drag(e, true)}
        onPointerCancel={() => {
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
                : "Drag to aim · Swipe up to bowl")}
      </div>
      <div className="controls">
        <button
          disabled={busy || me.done}
          aria-label="Aim left"
          onClick={() => move(-0.025)}
        >
          <ChevronLeft />
        </button>
        <button
          className="primary"
          disabled={busy || me.done}
          onPointerUp={(event) => {
            if (event.pointerType === "touch" && event.isPrimary) fire();
          }}
          onClick={(event) => {
            if (event.nativeEvent.pointerType !== "touch") fire();
          }}
        >
          Bowl　{me.balls.length + 1 > 2 ? 2 : me.balls.length + 1}/2
        </button>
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
