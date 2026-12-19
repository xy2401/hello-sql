import type { Database, Sqlite3Static, SqlValue } from '@sqlite.org/sqlite-wasm';
import { ecommerceSql, shopTables, shopVariation } from '../data/ecommerce';
import type { Exercise } from '../data/exercises';

type Cell = string | number | null;
export type Answer = { columns: string[]; rows: Cell[][] };
export type ShopSnapshot = Record<string, Answer>;
export type Attempt = {
  expected: Answer;
  actual?: Answer;
  passed?: boolean;
  message?: string;
  variant?: boolean;
};

function sameValue(a: Cell, b: Cell) {
  return a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-7);
}

export function compareResults(expected: Answer, actual: Answer, ordered: boolean): string {
  if (expected.columns.length !== actual.columns.length ||
      expected.columns.some((name, i) => name.toLowerCase() !== actual.columns[i].toLowerCase())) {
    return '请核对列名、别名和列的顺序。预期列为 ' + expected.columns.join('、');
  }
  if (expected.rows.length !== actual.rows.length) {
    return `应返回 ${expected.rows.length} 行，实际有 ${actual.rows.length} 行。检查筛选条件、连接和重复记录。`;
  }
  const remaining = actual.rows.slice();
  for (const [i, row] of expected.rows.entries()) {
    const matches = (other: Cell[]) => row.every((value, c) => sameValue(value, other[c]));
    if (ordered) {
      if (!matches(actual.rows[i])) return `第 ${i + 1} 行与预期不符，请核对数值和排序。`;
    } else {
      const found = remaining.findIndex(matches);
      if (found < 0) return `未找到与预期第 ${i + 1} 行匹配的记录。请检查重复值、NULL 和数据类型。`;
      remaining.splice(found, 1);
    }
  }
  return '';
}

function toCell(value: SqlValue): Cell {
  if (value === null || typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'bigint') return value.toString();
  throw new Error('请返回文本、数值或 NULL。');
}

// Let SQLite parse the statement, including semicolons inside literals and comments.
function query(db: Database, sql: string): Answer {
  const answer: Answer = { columns: [], rows: [] };
  const statements: string[] = [];
  db.exec({
    sql, columnNames: answer.columns, rowMode: 'array', saveSql: statements,
    callback(row) {
      if (answer.rows.length >= 200) throw new Error('结果超过 200 行，请检查连接条件或缩小范围。');
      answer.rows.push(row.map(toCell));
    },
  });
  if (statements.length !== 1) throw new Error('每次只运行一条 SQL，可以使用 CTE。');
  return answer;
}

export function readShop(sqlite: Sqlite3Static, variant: boolean): ShopSnapshot {
  const db = new sqlite.oo1.DB(':memory:', 'c');
  try {
    db.exec(ecommerceSql);
    if (variant) db.exec(shopVariation);
    return Object.fromEntries(shopTables.map(table => [
      table.name, query(db, `SELECT * FROM ${table.name} ORDER BY 1, 2`),
    ]));
  } finally {
    db.close();
  }
}

function execute(sqlite: Sqlite3Static, task: Exercise, source: string, variant: boolean, retry = false): Answer {
  const db = new sqlite.oo1.DB(':memory:', 'c');
  try {
    db.exec(ecommerceSql);
    if (variant) db.exec(shopVariation);
    const api = sqlite.capi;
    const readable = new Set<number>([api.SQLITE_SELECT, api.SQLITE_READ, api.SQLITE_FUNCTION, api.SQLITE_RECURSIVE]);
    const writable = new Set<number>([api.SQLITE_INSERT, api.SQLITE_UPDATE, api.SQLITE_DELETE]);
    api.sqlite3_limit(db.pointer!, api.SQLITE_LIMIT_LENGTH, 32768);
    api.sqlite3_limit(db.pointer!, api.SQLITE_LIMIT_SQL_LENGTH, 32768);
    api.sqlite3_limit(db.pointer!, api.SQLITE_LIMIT_COLUMN, 32);
    const rc = api.sqlite3_set_authorizer(db.pointer!, (_arg, action, table) => {
      if (readable.has(action)) return api.SQLITE_OK;
      if (task.writeTable && task.writeTable === table && writable.has(action)) return api.SQLITE_OK;
      return api.SQLITE_DENY;
    }, 0);
    if (rc !== api.SQLITE_OK) throw new Error('无法隔离练习数据库，请重新加载页面。');
    const result = query(db, source);
    if (!task.writeTable) return result;
    if (retry) query(db, source);
    // The table name comes only from the authored task, never from user input.
    return query(db, `SELECT * FROM ${task.writeTable} ORDER BY id`);
  } finally {
    db.close();
  }
}

export function judge(sqlite: Sqlite3Static, task: Exercise, source?: string, submit = false): Attempt {
  const expected = execute(sqlite, task, task.sql, false);
  if (source === undefined) return { expected };
  const actual = execute(sqlite, task, source, false);
  if (!submit) return { expected, actual };
  const message = compareResults(expected, actual, task.ordered);
  if (message) return { expected, actual, passed: false, message };
  const extraExpected = execute(sqlite, task, task.sql, true);
  const extraActual = execute(sqlite, task, source, true);
  const difference = compareResults(extraExpected, extraActual, task.ordered);
  if (difference) {
    return {
      expected: extraExpected, actual: extraActual, variant: true, passed: false,
      message: '样例通过，扩展数据未通过。' + difference,
    };
  }
  if (task.retry) {
    const repeated = execute(sqlite, task, source, true, true);
    if (compareResults(extraActual, repeated, false)) {
      return {
        expected: extraExpected, actual: repeated, variant: true, passed: false,
        message: '首次写入通过，重复执行后数据发生变化。请检查更新表达式是否幂等。',
      };
    }
  }
  return { expected, actual, passed: true, message: '通过！两组数据的结果均符合预期。' };
}
