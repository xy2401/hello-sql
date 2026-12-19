import { normalizeRows } from './workerHost';

// Shared by the browser worker and the blocking Node binding used in tests.
interface ArrowResult {
  numRows: number;
  schema: { fields: { name: string; type: { toString(): string; scale?: number } }[] };
  slice(start: number, end: number): { toArray(): { toJSON(): Record<string, unknown> }[] };
}

export const sampleOrders = `sale_day,region,amount
2026-03-01,华东,120
2026-03-01,华北,80
2026-03-02,华东,95
2026-03-02,华北,75
2026-03-02,华东,50`;

// Arrow decimals carry an unscaled signed integer. Avoid conversion to
// Number, which would lose precision for order IDs and large monetary sums.
function decimal(value: unknown, scale: number) {
  if (value == null) return value;
  const raw = String(value);
  if (!scale || !/^-?\d+$/.test(raw)) return raw;
  const negative = raw.startsWith('-');
  const digits = raw.replace(/^-/, '').padStart(scale + 1, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

export function duckdbResults(table: ArrowResult, maxRows: number) {
  // Arrow exposes DATE as UTC milliseconds. Read column types, never infer
  // dates from numeric values such as IDs or timestamps.
  const fields = table.schema.fields.filter(field => /^(Date(32|64)<|Decimal\[)/.test(field.type.toString()));
  const rows = table.slice(0, maxRows).toArray().map(row => {
    const values: Record<string, unknown> = row.toJSON();
    for (const { name: key, type } of fields) {
      const value = values[key];
      if ('scale' in type && typeof type.scale === 'number') {
        values[key] = decimal(value, type.scale);
      } else if (typeof value === 'number') {
        const day = new Date(value);
        if (Number.isFinite(day.getTime())) values[key] = day.toISOString().split('T')[0];
      }
    }
    return values;
  });
  return { ...normalizeRows(rows, maxRows), truncated: table.numRows > maxRows };
}
