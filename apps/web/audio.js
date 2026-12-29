import { useGame } from "./store.js";
let ctx, master;
export function unlock() {
  if (useGame.getState().muted || !window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    loadClip("roll");
    loadClip("pins");
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}
useGame.subscribe(({ muted }, prev) => {
  if (master && muted !== prev.muted)
    master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.005);
});
// Short UI cues with separate envelopes for countdown, frame start and scoring.
const cues = {
  click: [320, 550, 0.08, 0.045],
  tick: [760, 720, 0.09, 0.035],
  start: [420, 860, 0.19, 0.05],
  strike: [450, 1600, 0.34, 0.07],
  spare: [380, 940, 0.23, 0.06],
  gutter: [260, 58, 0.36, 0.075],
  podium: [280, 1240, 0.55, 0.065],
};
export function sound(type = "click") {
  if (useGame.getState().muted) return;
  unlock();
  if (!ctx || ctx.state === "closed") return;
  const [from, to, duration, level] = cues[type];
  const wave = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime;
  wave.type = type === "podium" || type === "strike" ? "triangle" : "sine";
  wave.frequency.value = from;
  wave.frequency.exponentialRampToValueAtTime(to, t + duration * 0.8);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  wave.connect(gain).connect(master);
  wave.start();
  wave.stop(t + duration);
}

const buffers = {};
async function loadClip(name) {
  try {
    const response = await fetch("/" + name + ".wav");
    if (response.ok)
      buffers[name] = await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    /* A failed sound download should never interrupt a match. */
  }
}
function clip(name, rate, level, delay = 0) {
  if (!ctx || useGame.getState().muted || !buffers[name]) return;
  const src = ctx.createBufferSource(),
    volume = ctx.createGain();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  volume.gain.value = level;
  src.connect(volume).connect(master);
  src.start(ctx.currentTime + delay);
  return () => src.stop();
}
export function rollSound(speed, level = 1) {
  unlock();
  return clip("roll", (1.42 * speed) / 10, level * 0.56);
}
// Look for the first pin that moves from its starting position in the
// authoritative 30 Hz replay. A clean miss has no pin impact sound.
export function impactSound({ before, frames, start }, remaining, level = 1) {
  const stride = 7 * (before.length + 1);
  for (let i = 0; i < frames.length; i += stride) {
    for (let j = 0; j < before.length; j++) {
      const k = i + 7 * (j + 1);
      if (
        Math.hypot(frames[k] - before[j].x, frames[k + 2] - before[j].z) > 0.009
      ) {
        const delay = Math.max(
          0,
          i / stride / 30 - (performance.now() - start) / 1000 - 0.03,
        );
        const count = before.length - remaining;
        return clip(
          "pins",
          1.18 - count * 0.018,
          level * (0.25 + count * 0.07),
          delay,
        );
      }
    }
  }
}
