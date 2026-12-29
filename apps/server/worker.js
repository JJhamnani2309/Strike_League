import { parentPort } from "node:worker_threads";
import { roll } from "../../packages/bowling-engine/roll.js";
parentPort.on("message", ({ shot, pins }) => {
  const result = roll(shot, pins);
  parentPort.postMessage(result, [result.frames.buffer]);
});
