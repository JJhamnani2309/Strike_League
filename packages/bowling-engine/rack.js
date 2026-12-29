export const rack = Array.from({ length: 10 }, (_, id) => {
  const row = Math.floor((Math.sqrt(8 * id + 1) - 1) / 2);
  return { id, x: (id - (row * (row + 2)) / 2) * 0.305, z: -row * 0.265 };
});
