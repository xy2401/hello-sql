import sqlite3InitModule, { type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { beforeAll, describe, expect, it } from 'vitest';
import { alternatives, exercises, levels } from '../../docs/.vitepress/theme/data/exercises';
import { compareResults, judge, readShop } from '../../docs/.vitepress/theme/runtime/exerciseJudge';
import { shopTables } from '../../docs/.vitepress/theme/data/ecommerce';

let sqlite: Sqlite3Static;
beforeAll(async () => {
  sqlite = await sqlite3InitModule();
});
const get = (id: string) => exercises.find(task => task.id === id)!;

describe('SQLite WASM practice', () => {
  it('previews the real schema and original records for both datasets', () => {
    const base = readShop(sqlite, false);
    const extra = readShop(sqlite, true);
    expect(shopTables.map(table => base[table.name].rows.length)).toEqual([6, 7, 12, 17, 12]);
    for (const table of shopTables) {
      expect(base[table.name].columns).toEqual(table.fields.split(', '));
      expect(extra[table.name].rows.length).toBeGreaterThan(base[table.name].rows.length);
    }
  });
  it('all reference answers run on both variants and have unique links', () => {
    expect(new Set(exercises.map(task => task.id)).size).toBe(exercises.length);
    expect(levels.map(level => exercises.filter(task => task.level === level).length)).toEqual([20, 25, 25, 15, 15]);
    for (const task of exercises) {
      const answer = judge(sqlite, task, task.sql, true);
      expect(answer.passed, task.id).toBe(true);
      expect(answer.expected.rows.length, task.id).toBeGreaterThan(0);
    }
    for (const [id, solution] of Object.entries(alternatives)) {
      expect(judge(sqlite, get(id), solution.sql, true).passed, id).toBe(true);
    }
  });
  it('every read exercise distinguishes a replay of the sample rows from a real solution', () => {
    const accepted: string[] = [];
    for (const task of exercises.filter(item => !item.writeTable)) {
      const { expected } = judge(sqlite, task);
      const literal = expected.rows.map(row => 'SELECT ' + row.map((value, i) => {
        const cell = typeof value === 'string' ? "'" + value.replaceAll("'", "''") + "'" : String(value);
        return cell + ' AS "' + expected.columns[i] + '"';
      }).join(', ')).join(' UNION ALL ');
      const result = judge(sqlite, task, literal, true);
      if (!result.variant || result.passed !== false) accepted.push(task.id);
    }
    expect(accepted).toEqual([]);
  });
  it('verifies actual amounts, a missing customer and split payments', () => {
    expect(judge(sqlite, get('monthly-sales')).expected.rows).toEqual([
      ['2026-01', 35700], ['2026-02', 24200], ['2026-03', 22900],
    ]);
    expect(judge(sqlite, get('payment-audit')).expected.rows).toContainEqual([107, 16700, 16700, 16700]);
    expect(judge(sqlite, get('audit-lines')).expected.rows).toEqual([[111, 9900, 9300, 600]]);
    expect(judge(sqlite, get('customer-orders')).expected.rows).toContainEqual([6, '赵舟', 0]);
    expect(judge(sqlite, get('median')).expected.rows).toEqual([[9900.5]]);
  });
  it('covers exact thresholds, fractions of a yuan, rounding, day seven and duplicate writes', () => {
    for (const [id, from, to] of [
      ['safe-stock', '>= 6', '> 6'],
      ['stock-value', '/ 100.0', '/ 100'],
      ['repricing', '>= 10', '> 10'],
      ['repricing', 'ROUND(price * CASE WHEN stock >= 10 THEN 0.90 ELSE 0.95 END)',
        'CAST(price * CASE WHEN stock >= 10 THEN 0.90 ELSE 0.95 END AS INTEGER)'],
      ['conversion', '+6 days', '+7 days'],
      ['retry-product', 'stock = excluded.stock', 'stock = stock + 10'],
    ]) {
      const task = get(id);
      expect(judge(sqlite, task, task.sql.replace(from, to), true).passed, id).toBe(false);
    }
  });
  it('accepts an alternative expression, rejects baked-in results and limits statements', () => {
    const first = get('first-order');
    expect(judge(sqlite, first, 'SELECT id, ordered_on, total FROM orders ORDER BY 2, 1 LIMIT 1;', true).passed).toBe(true);
    expect(judge(sqlite, first, "SELECT 101 id, '2026-01-03' ordered_on, 18400 total", true)).toMatchObject({
      passed: false, variant: true,
    });
    expect(judge(sqlite, first, "SELECT ';' AS str; -- ok").actual?.rows).toEqual([[';']]);
    expect(() => judge(sqlite, first, 'SELECT 1; SELECT 2')).toThrow(/一条/);
    expect(() => judge(sqlite, first, 'SELECT * FROM orders a, orders b, orders c')).toThrow(/200/);
    expect(() => judge(sqlite, first, 'DELETE FROM orders')).toThrow();
    expect(() => judge(sqlite, first, "ATTACH ':memory:' AS other")).toThrow();
  });
  it('checks writes against table state and never shares a previous attempt', () => {
    const task = get('safe-stock');
    expect(() => judge(sqlite, task, 'UPDATE orders SET total=0')).toThrow();
    expect(judge(sqlite, task, 'SELECT 1', true).passed).toBe(false);
    const first = judge(sqlite, task, task.sql, true);
    expect(first.actual?.rows[0].at(-1)).toBe(2);
    expect(judge(sqlite, task, task.sql, true)).toEqual(first);
  });
  it('distinguishes order, duplicates, NULL, aliases and numeric precision', () => {
    const a = { columns: ['x'], rows: [[1], [null], [1]] };
    const b = { columns: ['X'], rows: [[null], [1 + 1e-10], [1]] };
    expect(compareResults(a, b, false)).toBe('');
    expect(compareResults(a, b, true)).not.toBe('');
    expect(compareResults(a, { ...b, rows: [[1], [null], [null]] }, false)).not.toBe('');
    expect(compareResults(a, { ...b, rows: [[1], ['NULL'], [1]] }, false)).not.toBe('');
    expect(compareResults(a, { ...b, columns: ['y'] }, false)).not.toBe('');
  });
});
