import { z } from "zod";
export const modes = {
  quick: ["Quick Match", 2, 8],
  duel: ["1v1 Duel", 2, 2],
  doubles: ["2v2 Doubles", 4, 4],
  office: ["Office Championship", 2, 128],
  practice: ["Practice", 1, 1],
};
export const avatars = ["🦊", "🐯", "🐼", "🐸", "🐨", "🐙", "🦁", "🐲"];
const guest = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[^\p{C}<>]+$/u),
  avatar: z.int().min(0).max(7),
};
const code = z.string().regex(/^[A-Z2-9]{6}$/);
export const events = {
  create: z.strictObject({ ...guest, mode: z.enum(Object.keys(modes)) }),
  join: z.strictObject({ ...guest, code }),
  resume: z.strictObject({ code, token: z.string().length(48) }),
  ready: z.boolean(),
  leave: z.null(),
  start: z.string().uuid(),
  rematch: z.string().uuid(),
  shot: z.strictObject({
    id: z.string().uuid(),
    frame: z.int().min(1).max(5),
    turn: z.string().uuid(),
    attempt: z.int().min(0).max(1),
    x: z.number().min(-0.49).max(0.49),
    aim: z.number().min(-1).max(1),
    power: z.number().min(0).max(1),
    spin: z.number().min(-1).max(1),
  }),
};
