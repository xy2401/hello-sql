import type { ExecutionResult } from './types';

export function asNumber(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return;
  const n = Number(value);
  if (Number.isFinite(n)) return n;
}

// The chart is a preview of the sorted/filtered rows. Always keep the exact
// text from the table in labels, even for decimals beyond Number precision.
export function chartSeries(rows: ExecutionResult['rows'], key: string, label: string) {
  const points = rows.slice(0, 16).flatMap((row, i) => {
    const value = asNumber(row[key]);
    if (value === undefined) return [];
    const name = label ? String(row[label] ?? 'NULL') : `第 ${i + 1} 行`;
    return [{ name, value, text: String(row[key]) }];
  });
  const values = points.map(point => point.value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const total = values.reduce((sum, n) => sum + n, 0);
  const canPie = min >= 0 && total > 0 && Number.isFinite(total);
  const baseline = 158 - (-min / range) * 138;
  let offset = 0;
  const marks = points.map((point, index) => {
    const x = (index + .5) / points.length * 520;
    const y = 158 - ((point.value - min) / range) * 138;
    const percent = canPie ? point.value / total * 100 : 0;
    const color = `hsl(${(173 + index * 137) % 360} 56% 45%)`;
    const mark = { ...point, x, y, offset, percent, color };
    offset += percent;
    return mark;
  });
  return { marks, baseline, canPie, min, max };
}
