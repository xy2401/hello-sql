import type { CAPI, Database, SqlValue } from '@sqlite.org/sqlite-wasm';
import { measureSqliteChanges } from './sqliteChanges';
import { normalizeRows } from './workerHost';
import type { ExecutionResult } from './types';

// sqlite3_complete understands quoted strings, comments and the internal
// semicolons of CREATE TRIGGER. db.exec only collects its first result set.
function* statements(source: string, complete: CAPI['sqlite3_complete']) {
  let start = 0;
  for (let end = source.indexOf(';'); end >= 0; end = source.indexOf(';', end + 1)) {
    const sql = source.slice(start, end + 1);
    if (!complete(sql)) continue;
    yield { start, sql };
    start = end + 1;
  }
  if (start < source.length) yield { start, sql: source.slice(start) };
}

export function sqliteStatementAt(source: string, cursor: number, complete: CAPI['sqlite3_complete']) {
  const at = cursor === source.length ? cursor - 1 : cursor;
  if (!source[at] || /\s/.test(source[at])) return '';
  for (const { start, sql } of statements(source, complete)) {
    if (at < start || at >= start + sql.length) continue;
    // SQLite attaches comments after a semicolon to the *next* statement.
    // Skip quoted text before looking for comments, including quoted names.
    const tokens = /'[^']*'|"[^"]*"|`[^`]*`|\[[^\]]*\]|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g;
    for (const token of sql.matchAll(tokens)) {
      if (token.index > at - start) break;
      if (at - start < token.index + token[0].length && /^--|^\/\*/.test(token[0])) return '';
    }
    return sql.trim();
  }
  return '';
}

// A JOIN may project multiple fields called `id`. Object row mode would
// silently overwrite the earlier field. Disambiguate before creating records.
function uniqueNames(names: string[]) {
  const used = new Set<string>();
  return names.map(original => {
    let name = original;
    for (let n = 2; used.has(name); n++) name = `${original} (${n})`;
    used.add(name);
    return name;
  });
}

export function executeSqliteBatch(db: Database, complete: CAPI['sqlite3_complete'], source: string, maxRows: number) {
  const started = performance.now();
  const results: ExecutionResult[] = [];
  const affectedRows = measureSqliteChanges(db, () => {
    for (const { start, sql } of statements(source, complete)) {
      const columnNames: string[] = [];
      const rows: SqlValue[][] = [];
      let total = 0;
      try {
        db.exec({
          sql, columnNames, rowMode: 'array',
          callback(row) {
            if (total++ < maxRows) rows.push(row);
          },
        });
      } catch (error) {
        const line = source.slice(0, start + sql.search(/\S/)).split('\n').length;
        throw new Error(`第 ${line} 行起的语句执行失败\n${error instanceof Error ? error.message : error}`);
      }
      if (!columnNames.length) continue;
      const names = uniqueNames(columnNames);
      const records = rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i]])));
      results.push({
        ...normalizeRows(records, maxRows),
        columns: names.map(name => ({ name })),
        truncated: total > maxRows,
        sqlitePlan: /^\s*EXPLAIN\s+QUERY\s+PLAN\b/i.test(sql),
        message: `${total} 行结果`,
        elapsedMs: 0,
      });
    }
  });
  if (!results.length) results.push({ columns: [], rows: [], elapsedMs: 0, message: '语句执行成功' });
  // Both elapsed time and affectedRows describe the batch, including rolled-back writes.
  const elapsedMs = performance.now() - started;
  return results.map(result => ({ ...result, elapsedMs, affectedRows }));
}
