import { Worker } from "node:worker_threads";
import { availableParallelism } from "node:os";
export function pool(
  size = Math.min(6, Math.max(1, availableParallelism() - 1)),
) {
  const queue = [],
    workers = new Set();
  let closing = false;
  function dispatch() {
    for (const w of workers)
      if (queue.length && !w.task) {
        w.task = queue.shift();
        w.postMessage(w.task.data);
      }
  }
  function spawn() {
    const w = new Worker(new URL("./worker.js", import.meta.url));
    workers.add(w);
    w.on("message", (value) => {
      w.task.resolve(value);
      w.task = null;
      dispatch();
    });
    w.on("error", console.error);
    w.on("exit", () => {
      workers.delete(w);
      w.task?.reject(Error("Physics unavailable"));
      if (!closing) {
        spawn();
        dispatch();
      }
    });
  }
  for (let i = 0; i < size; i++) spawn();
  return {
    run: (shot, pins) =>
      new Promise((resolve, reject) => {
        if (queue.length >= 512) return reject(Error("Lanes busy. Try again."));
        queue.push({ data: { shot, pins }, resolve, reject });
        dispatch();
      }),
    close() {
      closing = true;
      for (const w of workers) w.terminate();
    },
  };
}
