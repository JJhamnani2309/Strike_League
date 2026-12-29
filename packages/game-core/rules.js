export function score(first, second) {
  const strike = first === 10,
    spare = !strike && first + second === 10;
  return {
    points: first + (second ?? 0) + (strike ? 5 : spare ? 3 : 0),
    strike,
    spare,
  };
}
export function compare(a, b) {
  return (
    a.group - b.group ||
    b.points - a.points ||
    b.strikes - a.strikes ||
    b.spares - a.spares ||
    b.first - a.first
  );
}
export function ranks(players) {
  const sorted = players.filter((p) => !p.spectator).sort(compare);
  let rank = 1;
  return sorted.map((p, i) => {
    if (i && compare(sorted[i - 1], p)) rank = i + 1;
    return { ...p, rank };
  });
}
// Only a playing stage can lead to another cut. Keep previous placement groups intact.
export const stages = [
  ["Qualification", 4, 22500],
  ["Semifinal", 3, 20000],
  ["Final", 3, 25000],
];
export function advance(players, stage) {
  const field = players.filter((p) => !p.group && !p.spectator);
  const cut = Math.min(
    stage === 0 ? 16 : 4,
    Math.max(2, Math.ceil(field.length / 2)),
  );
  for (const p of ranks(field))
    if (p.rank > cut) players.find((v) => v.id === p.id).group = 2 - stage;
}
export function teams(players) {
  return [0, 1].map((i) =>
    players
      .filter((p) => p.team === i && !p.spectator)
      .reduce((s, p) => s + p.points, 0),
  );
}
