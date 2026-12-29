import { create } from "zustand";
import { io } from "socket.io-client";
export const useGame = create(() => ({
  room: null,
  online: false,
  user: null,
  error: "",
  muted: localStorage.mute === "yes",
}));
export const set = useGame.setState;
export const socket = io({ autoConnect: false });
export const command = (event, data) =>
  new Promise((resolve) => {
    socket.timeout(10000).emit(event, data, (err, res) => {
      if (err) res = { error: "Connection interrupted" };
      if (res.error) set({ error: res.error });
      resolve(res);
    });
  });
export function remember(user) {
  sessionStorage.league = JSON.stringify(user);
  set({ user, error: "" });
}
export function clear() {
  sessionStorage.removeItem("league");
  history.replaceState(null, "", "/");
  set({ user: null, room: null });
}
socket.on("rack", ({ turn, pins }) => {
  const { user, room } = useGame.getState();
  if (user && room?.turn === turn) set({ user: { ...user, pins } });
});
socket.on("state", (room) => set({ room, offset: room.now - Date.now() }));
socket.on("disconnect", (reason) => {
  set({ online: false });
  if (reason === "io server disconnect") {
    clear();
    set({ error: "Session ended. Rejoin to play." });
    socket.connect();
  }
});
socket.on("removed", () => {
  clear();
  set({ error: "Lobby full" });
});
socket.on("connect", async () => {
  if (sessionStorage.league) {
    const { code, token } = JSON.parse(sessionStorage.league);
    const res = await command("resume", { code, token });
    if (res.error) clear();
    else remember(res);
  }
  set({ online: true });
});
socket.connect();
let ctx;
export function sound(win = false) {
  if (useGame.getState().muted || !window.AudioContext) return;
  ctx ??= new AudioContext();
  ctx.resume();
  const wave = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime;
  wave.frequency.value = win ? 400 : 160;
  wave.frequency.exponentialRampToValueAtTime(win ? 950 : 45, t + 0.13);
  gain.gain.value = 0.07;
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  wave.connect(gain).connect(ctx.destination);
  wave.start();
  wave.stop(t + 0.26);
}
