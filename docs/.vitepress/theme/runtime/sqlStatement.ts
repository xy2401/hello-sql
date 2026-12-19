import { PostgreSQL, SQLite } from '@codemirror/lang-sql';

// DuckDB and PGlite both support PostgreSQL dollar-quoted strings. SQLite
// uses its own native parser in the Worker to also handle trigger bodies.
export function postgresStatementAt(source: string, cursor: number) {
  const at = cursor === source.length ? cursor - 1 : cursor;
  if (!source[at] || /\s/.test(source[at])) return '';
  const tree = PostgreSQL.language.parser.parse(source);
  const token = tree.resolveInner(at, 1);
  if (token.name.endsWith('Comment')) return '';
  const active = tree.topNode.getChildren('Statement').find(node => node.from <= at && at < node.to);
  return active ? source.slice(active.from, active.to).trim() : '';
}

// Only reflow existing spaces before top-level clauses. Leave every literal,
// comment, quoted name, window expression and nested query untouched.
export function sqlLineBreaks(source: string, sqlite: boolean) {
  const parser = (sqlite ? SQLite : PostgreSQL).language.parser;
  const edits: { from: number; to: number; insert: string }[] = [];
  for (const statement of parser.parse(source).topNode.getChildren('Statement')) {
    for (const keyword of statement.getChildren('Keyword')) {
      const word = source.slice(keyword.from, keyword.to).toUpperCase();
      if (!/^(FROM|LEFT|RIGHT|INNER|FULL|CROSS|JOIN|WHERE|GROUP|HAVING|ORDER|LIMIT|OFFSET|RETURNING|VALUES|UNION|EXCEPT|INTERSECT|QUALIFY)$/.test(word)) continue;
      if (/^(LEFT|RIGHT|INNER|FULL|CROSS)$/.test(word) && !/^\s+(?:OUTER\s+)?JOIN\b/i.test(source.slice(keyword.to))) continue;
      if (word === 'JOIN' && /\b(LEFT|RIGHT|INNER|FULL|OUTER|CROSS)\s+$/i.test(source.slice(0, keyword.from))) continue;
      if (word === 'FROM' && /\b(DELETE|DISTINCT)\s+$/i.test(source.slice(0, keyword.from))) continue;
      let start = keyword.from;
      while (start > statement.from && /[ \t]/.test(source[start - 1])) start--;
      if (start < keyword.from && start > statement.from && !/[\r\n]/.test(source[start - 1])) {
        edits.push({ from: start, to: keyword.from, insert: '\n' });
      }
    }
  }
  return edits;
}
