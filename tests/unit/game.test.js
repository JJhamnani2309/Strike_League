import { test, expect } from "vitest";
import {
  score,
  ranks,
  advance,
  teams,
} from "../../packages/game-core/rules.js";
import { roll } from "../../packages/bowling-engine/roll.js";
import { rack } from "../../packages/bowling-engine/rack.js";
test("arcade bonuses and ceiling", () => {
  expect(score(10).points * 10).toBe(150);
  expect(score(0, 10).points).toBe(13);
  expect(score(4, 3).points).toBe(7);
  expect(score(0, 0).points).toBe(0);
});
test("ties at tournament boundary and placement", () => {
  const players = Array.from({ length: 101 }, (_, id) => ({
    id,
    points: 101 - id,
    first: 1,
    group: 0,
    strikes: 0,
    spares: 0,
    team: id % 2,
  }));
  players[16].points = players[15].points;
  advance(players, 0);
  expect(players.filter((p) => !p.group)).toHaveLength(17);
  advance(players, 1);
  expect(players.filter((p) => !p.group)).toHaveLength(4);
  expect(ranks(players)[16].rank).toBe(16);
  expect(teams(players)).toHaveLength(2);
});
test("gutter, bounded settling, standing pins and reproducibility", () => {
  const shot = { x: 0.49, power: 0.8, aim: 1, spin: 0 };
  const a = roll(shot, rack);
  expect(a.gutter).toBe(true);
  expect(a.standing).toHaveLength(10);
  const b = roll({ ...shot, x: 0, aim: 0 }, rack);
  expect(b.frames.length).toBeLessThanOrEqual(135 * 77);
  expect(b.standing.length).toBeLessThan(10);
  expect(roll(shot, b.standing).standing.map((p) => p.id)).toEqual(
    b.standing.map((p) => p.id),
  );
  expect(roll({ ...shot, x: 0, aim: 0 }, rack).standing).toEqual(b.standing);
});
test("tie breakers, shared placement, and combined doubles", () => {
  const base = {
    group: 0,
    points: 20,
    strikes: 0,
    spares: 0,
    first: 9,
    team: 1,
  };
  const players = [
    base,
    { ...base, first: 10 },
    { ...base, spares: 1, team: 0 },
    { ...base, strikes: 1, team: 0 },
  ];
  expect(teams(players)).toEqual([40, 40]);
  expect(
    ranks([...players, base]).map((p) => [
      p.strikes,
      p.spares,
      p.first,
      p.rank,
    ]),
  ).toEqual([
    [1, 0, 9, 1],
    [0, 1, 9, 2],
    [0, 0, 10, 3],
    [0, 0, 9, 4],
    [0, 0, 9, 4],
  ]);
});
test("a slow settling rack still returns a short, score-equivalent replay", () => {
  const shot = { x: -0.22499999999999998, power: 2 / 3, aim: 0.36, spin: 0 };
  const result = roll(shot, rack);
  expect(result.frames.length / 77 / 30).toBeLessThan(1.8);
  expect(result.standing).toEqual(roll(shot, rack, false).standing);
});
test("power increases speed and spin bends the ball in either direction", () => {
  const path = (power, spin) =>
    roll({ x: 0, aim: 0, power, spin }, rack).frames;
  const fast = path(1, 0),
    slow = path(0.2, 0);
  expect(fast[77 * 12 + 2]).toBeLessThan(slow[77 * 12 + 2]);
  for (const side of [-1, 1]) {
    const f = path(1, 0.4 * side);
    expect(side * f[77 * 21]).toBeGreaterThan(0.05);
    expect(side * f[77 * 20]).toBeGreaterThan(2 * side * f[77 * 10]);
  }
});
