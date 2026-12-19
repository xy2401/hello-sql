import sqlite3InitModule, { type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { beforeAll, describe, expect, it } from 'vitest';
import { scenarios } from '../../docs/reference/datasets/scenarios';
import { executeSqliteBatch } from '../../docs/.vitepress/theme/runtime/sqliteBatch';

describe('standalone SQLite scenarios', () => {
  let sqlite: Sqlite3Static;
  beforeAll(async () => { sqlite = await sqlite3InitModule(); });

  function run(sql: string) {
    const db = new sqlite.oo1.DB(':memory:', 'c');
    try {
      const results = executeSqliteBatch(db, sqlite.capi.sqlite3_complete, sql, 100);
      expect(results).toHaveLength(1);
      expect(results[0].affectedRows).toBe(0);
      return results[0].rows;
    } finally { db.close(); }
  }

  it('balances posted entries and preserves dormant accounts', () => {
    expect(run(scenarios.bank)).toEqual([
      { id: 'A', opening: 12000, net_change: -3000, closing: 9000 },
      { id: 'B', opening: 5000, net_change: 3000, closing: 8000 },
      { id: 'C', opening: 800, net_change: 0, closing: 800 },
    ]);
    expect(run(scenarios.bank.replace("'pending'", "'posted'"))[0].closing).toBe(7800);
  });
  it('counts both directions of a friendship only once', () => {
    expect(run(scenarios.friends)).toEqual([{ friend: 3 }, { friend: 4 }]);
  });
  it('preserves session order and deduplicates repeated payments', () => {
    expect(run(scenarios.funnel)).toEqual([{ views: 3, carts: 2, purchases: 1 }]);
    const reordered = scenarios.funnel.replace("('B',2,'pay'), ('B',3,'cart')", "('B',2,'cart'), ('B',3,'pay')");
    expect(run(reordered)[0].purchases).toBe(2);
  });
  it('counts late books even if they have since been returned', () => {
    expect(run(scenarios.loans)).toEqual([
      { book: '溪流图鉴', days_late: 5 }, { book: '春游地图', days_late: 1 },
    ]);
    expect(run(scenarios.loans.replace('2026-03-10', '2026-03-12'))).toEqual([
      { book: '溪流图鉴', days_late: 7 }, { book: '素描课', days_late: 2 },
    ]);
  });
  it('keeps only services meeting both inclusive thresholds', () => {
    expect(run(scenarios.logs)).toEqual([
      { service: 'orders', requests: 3, failures: 2, error_pct: 66.7 },
      { service: 'search', requests: 4, failures: 1, error_pct: 25 },
    ]);
  });
  it('uses the latest rating per viewer before counting voters', () => {
    expect(run(scenarios.movies)).toEqual([
      { movie: '海岛来信', voters: 2, mean_stars: 4.5 },
      { movie: '昨日灯火', voters: 2, mean_stars: 4 },
    ]);
  });
});
