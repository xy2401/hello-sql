import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { defaultSources } from '../../docs/.vitepress/theme/data/engineCatalog';
import { duckdbResults, sampleOrders } from '../../docs/.vitepress/theme/runtime/duckdbResults';
import { postgresStatementAt, sqlLineBreaks } from '../../docs/.vitepress/theme/runtime/sqlStatement';
import { chartSeries } from '../../docs/.vitepress/theme/runtime/resultChart';
import { compareResultText } from '../../docs/.vitepress/theme/runtime/resultSort';
import { executeSqliteBatch, sqliteStatementAt } from '../../docs/.vitepress/theme/runtime/sqliteBatch';
import { workbenchExample } from '../../docs/.vitepress/theme/runtime/workbenchExamples';

function sqlFromWorker(engine: string, name: string) {
  const file = new URL(`../../docs/.vitepress/theme/runtime/workers/${engine}.worker.ts`, import.meta.url);
  return readFileSync(file, 'utf8').split('const ' + name + ' = `')[1].split('`;')[0];
}

describe('SQLite statements and result sets', () => {
  let sqlite: Sqlite3Static;
  let db: Database;
  beforeAll(async () => {
    sqlite = await sqlite3InitModule();
  });
  beforeEach(() => { db = new sqlite.oo1.DB(':memory:', 'c'); });
  afterEach(() => { db.close(); });
  function run(sql: string, maxRows = 1000) {
    return executeSqliteBatch(db, sqlite.capi.sqlite3_complete, sql, maxRows);
  }

  it.each(['sqlite', 'postgres'])('%s never selects a statement from whitespace or a comment', engine => {
    const at = (sql: string, cursor: number) => engine === 'sqlite'
      ? sqliteStatementAt(sql, cursor, sqlite.capi.sqlite3_complete)
      : postgresStatementAt(sql, cursor);
    const sql = "  SELECT '--not a comment' AS x; -- 备注\n\n /* note; */ DELETE /* inner */ FROM test; ";
    for (const part of ['  SELECT', ' AS', '; --', '-- 备注', '备注', '\n\n', ' /*', '/* note', 'note;', '*/', 'inner', ' FROM']) {
      const index = sql.indexOf(part) + (part === '; --' ? 1 : 0);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(at(sql, index), part).toBe('');
    }
    expect(at(sql, sql.length)).toBe('');
    expect(at(sql, sql.indexOf('--not'))).toBe("SELECT '--not a comment' AS x;");
    expect(at(sql, sql.indexOf('DELETE'))).toContain('DELETE /* inner */ FROM test;');
    const adjacent = 'DELETE FROM test;SELECT 1;';
    expect(at(adjacent, adjacent.indexOf('SELECT'))).toBe('SELECT 1;');
    expect(at(adjacent, adjacent.length)).toBe('SELECT 1;');
    expect(at('SELECT 1; -- trailing', 'SELECT 1; -- trailing'.length)).toBe('');
  });

  it('does not split trigger bodies, comments, quoted identifiers or strings', () => {
    const source = `CREATE TABLE jobs(name TEXT);
      CREATE TABLE log(name TEXT);
      CREATE TRIGGER record AFTER INSERT ON jobs BEGIN
        INSERT INTO log VALUES('one;');
        INSERT INTO log VALUES(new.name);
      END;
      INSERT INTO jobs VALUES('two');
      -- this ; is a comment
      SELECT name AS "a;b" FROM log ORDER BY rowid;
      /* nested ; */ SELECT 'done;' AS status`;
    const output = run(source);
    expect(output).toHaveLength(2);
    expect(output[0].rows).toEqual([{ 'a;b': 'one;' }, { 'a;b': 'two' }]);
    expect(output[1].rows).toEqual([{ status: 'done;' }]);
    expect(output[1].affectedRows).toBe(3);
    const active = sqliteStatementAt(source, source.indexOf('new.name'), sqlite.capi.sqlite3_complete);
    expect(active.startsWith('CREATE TRIGGER')).toBe(true);
    expect(active.endsWith('END;')).toBe(true);
  });

  it('returns each projected result, including empty queries, and caps each display independently', () => {
    const output = run('SELECT 0 AS id WHERE 0; SELECT 1 AS x UNION ALL SELECT 2; SELECT 3 AS n; -- done', 1);
    expect(output).toHaveLength(3);
    expect(output[0]).toMatchObject({ rows: [], columns: [{ name: 'id' }] });
    expect(output[1]).toMatchObject({ rows: [{ x: 1 }], message: '2 行结果', truncated: true });
    expect(output[2]).toMatchObject({ rows: [{ n: 3 }], truncated: false });
    expect(run('SELECT 1 AS id, 2 AS id;')[0].rows).toEqual([{ id: 1, 'id (2)': 2 }]);
    expect(run('CREATE TABLE foo(x); INSERT INTO foo VALUES (1);')[0].affectedRows).toBe(1);
    expect(() => run('SELECT 1;\nSELECT a FROM missing;')).toThrow('第 2 行');
    expect(run('SELECT 1;')[0].affectedRows).toBe(0);
  });

  it('retains both rollback and EXPLAIN snapshots after dropping the temporary tables', () => {
    db.exec(sqlFromWorker('sqlite', 'schemaSql'));
    db.exec(sqlFromWorker('sqlite', 'seedSql'));
    const tx = run(workbenchExample('sqlite', 'transaction-rollback')!.sql);
    expect(tx).toHaveLength(2);
    expect(tx[0].rows.map(row => row.changed)).toEqual([89, 95, 90]);
    expect(tx[1].rows.map(row => row.restored)).toEqual([88, 94, 89]);
    expect(tx[1].affectedRows).toBe(3);
    const plans = run(workbenchExample('sqlite', 'indexes')!.sql);
    expect(plans).toHaveLength(2);
    expect(plans.every(plan => plan.sqlitePlan)).toBe(true);
    expect(plans[0].rows.map(row => row.detail).join(' ')).toContain('TEMP B-TREE');
    expect(plans[1].rows.map(row => row.detail).join(' ')).toContain('demo_category_score');
    expect(db.selectValue('SELECT COUNT(*) FROM sqlite_temp_master')).toBe(0);
  });
});

describe('engine-specific examples', () => {
  it('rejects unknown IDs and does not interpret arbitrary strings as SQL', () => {
    expect(workbenchExample('sqlite', 'SELECT 1')).toBeUndefined();
    expect(workbenchExample('sqlite', 'csv-analysis')).toBeUndefined();
    expect(workbenchExample('duckdb', 'join-left')).toBeUndefined();
    expect(workbenchExample('indexeddb', null)).toBeUndefined();
    expect(workbenchExample('pglite', 'constructor')).toBeUndefined();
  });

  it('finds a PostgreSQL statement containing dollar-quoted semicolons', () => {
    const sql = 'SELECT 1; SELECT $val$a;b$val$ AS label; SELECT 3;';
    expect(postgresStatementAt(sql, sql.indexOf('b$val'))).toBe('SELECT $val$a;b$val$ AS label;');
  });

  it('wraps clauses without rewriting literals, window frames, joins or comments', () => {
    const source = "SELECT ' from t' AS txt, SUM(n) OVER (ORDER BY t.id) AS total FROM t LEFT JOIN u ON t.id = u.id WHERE n > 0 -- limit 3";
    let formatted = source;
    for (const edit of sqlLineBreaks(source, true).reverse()) {
      formatted = formatted.slice(0, edit.from) + edit.insert + formatted.slice(edit.to);
    }
    expect(formatted).toBe("SELECT ' from t' AS txt, SUM(n) OVER (ORDER BY t.id) AS total\nFROM t\nLEFT JOIN u ON t.id = u.id\nWHERE n > 0 -- limit 3");
    expect(sqlLineBreaks(formatted, true)).toEqual([]);
    expect(sqlLineBreaks('SELECT $$text from t$$ AS txt', false)).toEqual([]);
  });

  it('distinguishes zeros, missing values and negative numbers in chart previews', () => {
    const mixed = chartSeries([{ n: null }, { n: '0' }, { n: -2 }, { n: 3 }], 'n', '');
    expect(mixed.canPie).toBe(false);
    expect(mixed.marks.map(mark => mark.value)).toEqual([0, -2, 3]);
    expect(mixed.marks[0].y).toBe(mixed.baseline);
    expect(mixed.marks[1].y).toBeGreaterThan(mixed.baseline);
    const sales = chartSeries([{ n: 10 }, { n: 30 }], 'n', '');
    expect(sales.canPie).toBe(true);
    expect(sales.marks.map(mark => mark.percent)).toEqual([25, 75]);
  });

  it('sorts exact signed decimals, exponents and BIGINT strings without rounding', () => {
    const values = ['0.9', '-2.00', '-10.20', '0.25', '9999999999999999.99', '9999999999999999.98', '1e-3', '0', '2e2', '.09'];
    expect(values.sort(compareResultText)).toEqual(['-10.20', '-2.00', '0', '1e-3', '.09', '0.25', '0.9', '2e2', '9999999999999999.98', '9999999999999999.99']);
    expect(compareResultText('9007199254740993', '9007199254740992')).toBeGreaterThan(0);
    expect(compareResultText('-001.0', '-1.00')).toBe(0);
    expect(compareResultText('-0', '0.000')).toBe(0);
    expect(compareResultText('item2', 'item10')).toBeLessThan(0);
  });

  it('uses DuckDB-Wasm with packaged CSV, typed dates and real enrollment statuses', async () => {
    const require = createRequire(import.meta.url);
    const duckdb = require('@duckdb/duckdb-wasm/blocking');
    const db = await duckdb.createDuckDB({
      mvp: { mainModule: require.resolve('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm'), mainWorker: '' },
      eh: { mainModule: require.resolve('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm'), mainWorker: '' },
    }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
    await db.instantiate();
    const conn = db.connect();
    try {
      conn.query(sqlFromWorker('duckdb', 'seedSql'));
      const report = duckdbResults(conn.query(defaultSources.duckdb), 10);
      expect(report.rows.find(row => row.course === 'SQL 从入门到进阶')).toMatchObject({
        enrolled_students: '3', active_students: '1',
      });
      db.registerFileText('hello-sql-orders.csv', sampleOrders);
      const sales = duckdbResults(conn.query(workbenchExample('duckdb', 'csv-analysis')!.sql), 1);
      expect(sales.rows).toEqual([{ sale_day: '2026-03-01', orders: '2', sales: '200' }]);
      expect(sales.truncated).toBe(true);
      const values = duckdbResults(conn.query("SELECT DATE '1969-12-31' AS day, NULL::DATE AS missing, 1772323200000::DOUBLE AS n"), 1);
      expect(values.rows).toEqual([{ day: '1969-12-31', missing: null, n: 1772323200000 }]);
      const decimals = duckdbResults(conn.query('SELECT -12.45 AS price, 0.0042 AS rate, 9999999999999999.99 AS large'), 1);
      expect(decimals.rows).toEqual([{ price: '-12.45', rate: '0.0042', large: '9999999999999999.99' }]);
    } finally { conn.close(); }
  }, 15000);

  it('runs the JSONB example with the local PGlite schema', async () => {
    const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
    const db = await PGlite.create('memory://');
    try {
      await db.exec(sqlFromWorker('pglite', 'schemaSql'));
      await db.exec(sqlFromWorker('pglite', 'seedSql'));
      const result = await db.query(workbenchExample('pglite', 'jsonb-query')!.sql);
      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toMatchObject({ title: 'JOIN 与关系' });
    } finally { await db.close(); }
  }, 15000);
});
