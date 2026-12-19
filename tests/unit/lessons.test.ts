import { readFileSync } from 'node:fs';
import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lessons } from '../../docs/.vitepress/theme/data/lessonExamples';
import { executeSqliteBatch } from '../../docs/.vitepress/theme/runtime/sqliteBatch';
import { workbenchExample } from '../../docs/.vitepress/theme/runtime/workbenchExamples';

const worker = readFileSync(new URL('../../docs/.vitepress/theme/runtime/workers/sqlite.worker.ts', import.meta.url), 'utf8');
const article = (id: string) => readFileSync(new URL(`../../docs/reference/learn/${id}.md`, import.meta.url), 'utf8');

describe('SQL course on the SQLite workbench', () => {
  let sqlite: Sqlite3Static;
  let db: Database;
  beforeAll(async () => { sqlite = await sqlite3InitModule(); });
  beforeEach(() => {
    db = new sqlite.oo1.DB(':memory:', 'c');
    for (const name of ['schemaSql', 'seedSql']) {
      db.exec(worker.split('const ' + name + ' = `')[1].split('`;')[0]);
    }
  });
  afterEach(() => { db.close(); });

  function run(sql: string) {
    return executeSqliteBatch(db, sqlite.capi.sqlite3_complete, sql, 1000).map(result => result.rows);
  }

  function values(id: string, field: string) {
    return run(workbenchExample('sqlite', id)!.sql)[0].map(row => row[field]);
  }

  it('connects every course page to the same SQL in the workbench', () => {
    expect(new Set(lessons.map(item => item.id)).size).toBe(20);
    const contents = article('index');
    for (const { id, title, sql } of lessons) {
      expect(contents).toContain(`](./${id})`);
      expect(article(id)).toContain(`<SqlLesson id="${id}" />`);
      expect(article(id)).toContain(`· ${title}`);
      expect(workbenchExample('sqlite', id)?.sql).toBe(sql);
    }
  });

  it.each(lessons)('$id runs twice without changing the main database or leaving temporary tables', ({ sql }) => {
    const before = sqlite.capi.sqlite3_js_db_export(db);
    const results = run(sql);
    expect(results[0].length).toBeGreaterThan(0);
    expect(run(sql)).toEqual(results);
    expect(Buffer.compare(sqlite.capi.sqlite3_js_db_export(db), before)).toBe(0);
    expect(db.selectValue('SELECT COUNT(*) FROM sqlite_temp_master')).toBe(0);
  });

  it('matches the documented filters, NULLs and ordering', () => {
    expect(values('database', 'instructor_id')).toEqual([1, 2, 1, 2]);
    expect(values('select-basic', 'score')).toEqual([97, 96, 95, 94, 93, 92, 91, 90]);
    expect(values('filter', 'id')).toEqual([2, 4, 10]);
    expect(values('pagination', 'id')).toEqual([2, 6, 10]);
    expect(values('null', 'outside')).toEqual([null, 0, null]);
    expect(values('functions', 'follow_up')).toEqual(['2026-02-08', '2026-02-10', '2026-02-19']);
    expect(values('case', 'label')).toEqual(['精选', '精选', '推荐', '推荐', '常规']);
  });

  it('preserves unmatched courses, missing days and ties', () => {
    expect(values('aggregate', 'mean')).toEqual([95.5, 91.5, 91.5]);
    expect(values('join-left', 'enrolled_students')).toEqual([3, 1, 2, 0]);
    expect(values('join-left', 'active_students')).toEqual([1, 1, 2, 0]);
    expect(values('subqueries', 'id')).toEqual([3, 4, 5, 6, 7, 9, 10]);
    expect(values('sets', 'user_id')).toEqual([3]);
    expect(values('cte', 'signups')).toEqual([1, 1, 0, 0, 1]);
    expect(values('window-rank', 'place')).toEqual([1, 1, 3, 4]);
    expect(values('window-rank', 'tier')).toEqual([1, 1, 2, 3]);
  });

  it('shows both observations for rollback and plan comparison', () => {
    expect(values('writes', 'note')).toEqual(['今晚复习！']);
    expect(values('schema', 'score')).toEqual([94, 97]);
    expect(run(workbenchExample('sqlite', 'views')!.sql)).toEqual([[{ live_count: 9, snapshot_count: 8 }]]);
    const tx = run(workbenchExample('sqlite', 'transaction-rollback')!.sql);
    expect(tx.map(rows => rows.map(row => row.changed ?? row.restored))).toEqual([[89, 95, 90], [88, 94, 89]]);
    const plans = run(workbenchExample('sqlite', 'indexes')!.sql);
    expect(plans[0].some(row => row.detail === 'USE TEMP B-TREE FOR ORDER BY')).toBe(true);
    expect(plans[1]).toEqual([expect.objectContaining({ detail: expect.stringContaining('demo_category_score') })]);
    expect(values('json', 'tags_type')).toEqual(['array', 'array', 'array', null]);
    expect(values('project', 'assigned')).toEqual([12, 2, 4, 0]);
    expect(values('project', 'finished')).toEqual([6, 0, 0, 0]);
    expect(values('project', 'percent_done')).toEqual([50, 0, 0, null]);
  });

  it('reproduces the employee hierarchy and flags the negative balance in the warehouse ledger', () => {
    const source = readFileSync(new URL('../../docs/reference/datasets/operations.md', import.meta.url), 'utf8');
    const staff = source.split('const staff = `')[1].split('`')[0];
    const stock = source.split('const stock = `')[1].split('`')[0];
    const [people] = run(staff);
    expect(people).toHaveLength(7);
    expect(people[6]).toMatchObject({ depth: 3, path: '乔远 / 李晓 / 林峻 / 罗文' });
    expect(people.slice(3, 5).map(person => person.dept_rank)).toEqual([2, 2]);
    const [ledger] = run(stock);
    expect(ledger).toHaveLength(8);
    expect(ledger.filter(row => row.status === '核查')).toMatchObject([{ id: 3, balance: -2 }]);
    const summary = source.split('```sql')[1].split('```')[0];
    const [totals] = run(stock.slice(0, stock.lastIndexOf('SELECT id,')) + summary);
    expect(totals.map(row => [row.closing, row.lowest_after_movement])).toEqual([[5, -2], [4, 4], [5, 5]]);
  });
});
