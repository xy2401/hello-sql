export const records = [
  { id: 1, x: 1, y: 0, kind: 'book' },
  { id: 2, x: 0.8, y: 0.6, kind: 'video' },
  { id: 3, x: 0, y: 1, kind: 'book' },
] as const;

export function rankVectors(degrees: number, booksOnly: boolean, k: number) {
  const radians = degrees * Math.PI / 180;
  const x = Math.cos(radians);
  const y = Math.sin(radians);
  const ranked = records.map(item => ({ ...item, score: item.x * x + item.y * y }))
    .sort((a, b) => Math.abs(b.score - a.score) < 1e-12 ? a.id - b.id : b.score - a.score);
  const eligible = (record: typeof ranked[number]) => !booksOnly || record.kind === 'book';
  return {
    x, y, ranked,
    before: ranked.filter(eligible).slice(0, k),
    after: ranked.slice(0, k).filter(eligible),
  };
}
