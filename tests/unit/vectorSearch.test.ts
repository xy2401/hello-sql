import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rankVectors, records } from '../../docs/matrix/vectorSearch';

describe('vector search lesson', () => {
  it('uses the same three labeled unit vectors as both database manuals', () => {
    for (const item of records) expect(Math.hypot(item.x, item.y)).toBeCloseTo(1);
    const example = (db: string) => readFileSync('docs/products/' + db + '/syntax/index.md', 'utf8');
    const milvus = example('milvus').match(/rows = (\[[\s\S]*?\n\s*\])/);
    const qdrant = example('qdrant').match(/-d '(\{"points":\[[\s\S]*?\]\})'/);
    expect(JSON.parse(milvus![1].replace(/,\s*\]$/, ']'))).toEqual(
      records.map(({ id, x, y, kind }) => ({ id, embedding: [x, y], kind })));
    expect(JSON.parse(qdrant![1]).points).toEqual(
      records.map(({ id, x, y, kind }) => ({ id, vector: [x, y], payload: { kind } })));
  });

  it('shows how post-filtering can lose a book from the top two', () => {
    const value = rankVectors(0, true, 2);
    expect(value.ranked.map(row => row.score)).toEqual([1, 0.8, 0]);
    expect(value.before.map(row => row.id)).toEqual([1, 3]);
    expect(value.after.map(row => row.id)).toEqual([1]);
  });

  it('updates ranks when the direction changes, resolves ties and caps by available books', () => {
    expect(rankVectors(90, false, 2).before.map(row => row.id)).toEqual([3, 2]);
    expect(rankVectors(45, true, 1).before.map(row => row.id)).toEqual([1]);
    for (let angle = 0; angle <= 90; angle++) {
      for (const k of [1, 2, 3]) {
        const result = rankVectors(angle, true, k);
        expect(result.before).toHaveLength(Math.min(k, 2));
        expect(result.before.every(point => point.kind === 'book')).toBe(true);
        const all = rankVectors(angle, false, k);
        expect(all.after).toEqual(all.before);
      }
    }
  });
});
