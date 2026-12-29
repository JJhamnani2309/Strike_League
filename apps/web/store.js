import { create } from "zustand";
import { io } from "socket.io-client";
export const useGame = create(() => ({
  room: null,
  online: false,
  user: null,
  error: "",
  muted: localStorage.mute === "yes",
  shotPending: false,
}));
export const set = useGame.setState;
let deferredRoom = null;
export function beginShot() {
  deferredRoom = null;
  set({ shotPending: true });
}
export function finishShot() {
  const room = deferredRoom;
  deferredRoom = null;
  set({
    shotPending: false,
    ...(room ? { room, offset: room.now - Date.now() } : {}),
  });
}
export const socket = io(
  import.meta.env.VITE_SERVER_URL ||
    (import.meta.env.DEV
      ? "http://localhost:3000"
      : "https://strikeleague-production.up.railway.app"),
  { autoConnect: false },
);
export const command = (event, data) =>
  new Promise((resolve) => {
    if (event === "shot" && !socket.connected)
      return resolve({ error: "Disconnected" });
    socket
      .timeout(event === "shot" ? 2800 : 10000)
      .emit(event, data, (err, res) => {
        if (err && event === "shot" && socket.connected) {
          // Recover the authoritative rack without ever resubmitting the shot.
          socket.timeout(1500).emit("sync", null, (failure, snapshot) => {
            if (failure) {
              socket.disconnect().connect();
              return;
            }
            restoreRack(snapshot);
          });
        }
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
function restoreRack({ turn, pins }) {
  const { user, room } = useGame.getState();
  if (pins && user && room?.turn === turn)
    set({ user: { ...user, pins }, error: "" });
}
socket.on("rack", restoreRack);
socket.on("state", (room) => {
  if (useGame.getState().shotPending) {
    deferredRoom = room;
    return;
  }
  set({ room, offset: room.now - Date.now() });
});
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
