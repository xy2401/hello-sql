import { describe, expect, it } from 'vitest';
import { formatSampleCell, formatSampleDuration, formatSampleMetric, parseSampleDataset, sampleResultTable } from '../../docs/.vitepress/theme/data/sampleData';

function dataset(language = 'sql', result: unknown = []) {
  return {
    schemaVersion: 1, id: 'example', title: '示例', description: '查询与结果', language,
    source: { label: 'fixture', url: '', recordedAt: '', engine: 'fixture' },
    examples: [{ id: 'query', title: '查询', category: '查询', query: 'SELECT 1;', notes: [], status: 'passed', result }],
  };
}

describe('portable query snapshots', () => {
  it('accepts all 7 multi-model query languages without requiring MongoDB fields', () => {
    expect(parseSampleDataset(dataset()).language).toBe('sql');
    expect(parseSampleDataset(dataset('javascript', null)).examples[0].result).toBeNull();
    expect(parseSampleDataset(dataset('json', [{ _id: 'ORD-0001' }])).language).toBe('json');
    expect(parseSampleDataset(dataset('cypher', [{ node: 'svc-gw' }])).language).toBe('cypher');
    expect(parseSampleDataset(dataset('cql', [{ tenant_id: 'cn-east' }])).language).toBe('cql');
    expect(parseSampleDataset(dataset('flux', [{ _value: 42 }])).language).toBe('flux');
    expect(parseSampleDataset(dataset('redis', [{ step: 1, reply: 'OK' }])).language).toBe('redis');
    expect(() => parseSampleDataset(dataset('python'))).toThrow(/查询语言/);
  });

  it('distinguishes null and zero results from missing or skipped outputs', () => {
    expect(parseSampleDataset(dataset('sql', 0)).examples[0].result).toBe(0);
    const missing = dataset();
    delete (missing.examples[0] as { result?: unknown }).result;
    expect(() => parseSampleDataset(missing)).toThrow(/缺少结果/);
    const skipped = dataset();
    skipped.examples[0].status = 'skipped';
    expect(() => parseSampleDataset(skipped)).toThrow(/成功结果/);
    delete (skipped.examples[0] as { result?: unknown }).result;
    expect(parseSampleDataset(skipped).examples[0].status).toBe('skipped');
  });

  it('rejects duplicate case IDs before selection becomes ambiguous', () => {
    const value = dataset();
    value.examples.push({ ...value.examples[0] });
    expect(() => parseSampleDataset(value)).toThrow(/重复/);
  });

  it('rejects executable source links from a loaded snapshot', () => {
    const value = dataset();
    value.source.url = 'javascript:alert(1)';
    expect(() => parseSampleDataset(value)).toThrow(/HTTP/);
  });

  it('accepts optional cross-database execution stats with text or JSON plans', () => {
    const sqlWithPlan = dataset('sql', [{ id: 1 }]);
    (sqlWithPlan.examples[0] as Record<string, unknown>).execution = {
      durationMs: 1.456,
      summary: 'Index Only Scan using idx_movies_year',
      metrics: [
        { label: '扫描行数', value: 1200, unit: 'rows' },
        { label: '命中缓存', value: '32 blocks' },
      ],
      plan: 'Index Only Scan using idx_movies_year on movies (actual time=0.04..1.45 rows=5 loops=1)',
    };
    const parsedSql = parseSampleDataset(sqlWithPlan);
    expect(parsedSql.examples[0].execution?.durationMs).toBe(1.456);
    expect(parsedSql.examples[0].execution?.metrics).toHaveLength(2);

    const mongoWithPlan = dataset('javascript', [{ title: 'Movie' }]);
    (mongoWithPlan.examples[0] as Record<string, unknown>).execution = {
      durationMs: 4,
      summary: 'IXSCAN · 扫描 5 键，扫描 5 文档',
      metrics: [
        { label: '扫描索引键', value: 5, unit: 'keys' },
        { label: '扫描文档', value: 5, unit: 'docs' },
      ],
      plan: { queryPlanner: { winningPlan: { stage: 'FETCH', inputStage: { stage: 'IXSCAN' } } }, executionStats: { executionTimeMillis: 4 } },
    };
    const parsedMongo = parseSampleDataset(mongoWithPlan);
    expect(parsedMongo.examples[0].execution?.plan).toEqual({
      queryPlanner: { winningPlan: { stage: 'FETCH', inputStage: { stage: 'IXSCAN' } } },
      executionStats: { executionTimeMillis: 4 },
    });
  });

  it('rejects malformed or non-passed execution metadata', () => {
    const negativeDuration = dataset();
    (negativeDuration.examples[0] as Record<string, unknown>).execution = { durationMs: -1 };
    expect(() => parseSampleDataset(negativeDuration)).toThrow(/执行耗时/);

    const emptyExecution = dataset();
    (emptyExecution.examples[0] as Record<string, unknown>).execution = {};
    expect(() => parseSampleDataset(emptyExecution)).toThrow(/为空/);

    const badMetric = dataset();
    (badMetric.examples[0] as Record<string, unknown>).execution = { metrics: [{ label: '', value: 10 }] };
    expect(() => parseSampleDataset(badMetric)).toThrow(/执行指标/);

    const blankPlan = dataset();
    (blankPlan.examples[0] as Record<string, unknown>).execution = { plan: '   ' };
    expect(() => parseSampleDataset(blankPlan)).toThrow(/执行计划内容/);

    const unknownField = dataset();
    (unknownField.examples[0] as Record<string, unknown>).execution = { durationMs: 1, extra: true };
    expect(() => parseSampleDataset(unknownField)).toThrow(/未知字段/);

    const skippedWithPlan = dataset();
    skippedWithPlan.examples[0].status = 'skipped';
    delete (skippedWithPlan.examples[0] as { result?: unknown }).result;
    (skippedWithPlan.examples[0] as Record<string, unknown>).execution = { durationMs: 2 };
    expect(() => parseSampleDataset(skippedWithPlan)).toThrow(/未通过的操作不能展示执行计划/);
  });

  it('validates all 22 synced public database snapshots including captured execution plans', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    for (const [filename, expectedTotal, expectedPassed, expectedWithPlan] of [
      ['browser.json', 8, 8, 8],
      ['mongodb.json', 22, 20, 10],
      ['postgresql.json', 8, 8, 8],
      ['mysql.json', 8, 8, 8],
      ['mariadb.json', 8, 8, 8],
      ['sqlite.json', 8, 8, 8],
      ['duckdb.json', 8, 8, 8],
      ['mssqlserver.json', 8, 8, 8],
      ['oracle.json', 8, 8, 8],
      ['clickhouse.json', 8, 8, 8],
      ['timescaledb.json', 8, 8, 8],
      ['elasticsearch.json', 8, 8, 8],
      ['tidb.json', 8, 8, 8],
      ['cockroachdb.json', 8, 8, 8],
      ['opensearch.json', 8, 8, 8],
      ['couchdb.json', 8, 8, 8],
      ['neo4j.json', 8, 8, 8],
      ['influxdb.json', 8, 8, 8],
      ['redis.json', 8, 8, 8],
      ['valkey.json', 8, 8, 8],
      ['cassandra.json', 8, 8, 8],
      ['scylladb.json', 8, 8, 8],
    ] as const) {
      const file = path.resolve(__dirname, `../../docs/public/sample-data/${filename}`);
      const parsed = parseSampleDataset(JSON.parse(fs.readFileSync(file, 'utf8')));
      expect(parsed.examples).toHaveLength(expectedTotal);
      expect(parsed.examples.filter(item => item.status === 'passed')).toHaveLength(expectedPassed);
      const withExecution = parsed.examples.filter(item => item.execution !== undefined);
      expect(withExecution).toHaveLength(expectedWithPlan);
      expect(withExecution.every(item => typeof item.execution?.durationMs === 'number' && Boolean(item.execution?.summary) && item.execution?.plan !== undefined)).toBe(true);
    }
  });
});

describe('JSON table projection', () => {
  it('shows counters, index names, null and empty arrays without inventing rows', () => {
    expect(sampleResultTable(21349).rows).toEqual([[21349]]);
    expect(sampleResultTable('title_text').rows).toEqual([['title_text']]);
    expect(sampleResultTable(null).rows).toEqual([[null]]);
    expect(sampleResultTable([])).toEqual({ columns: [], rows: [] });
    expect(sampleResultTable({}).rows).toEqual([[{}]]);
  });

  it('unions document fields while preserving nested Extended JSON and absent fields', () => {
    const id = { $oid: '573a1390f29313caabcd446f' };
    const table = sampleResultTable([{ _id: id, title: '电影', genres: ['Drama'] }, { year: 2000 }]);
    expect(table.columns.map(column => column.label)).toEqual(['_id', 'title', 'genres', 'year']);
    expect(table.rows).toEqual([[id, '电影', ['Drama'], undefined], [undefined, undefined, undefined, 2000]]);
    expect(formatSampleCell(id)).toBe('{"$oid":"573a1390f29313caabcd446f"}');
    expect(formatSampleCell(undefined)).toBe('—');
    expect(formatSampleCell(null)).toBe('null');
  });

  it('keeps mixed scalar/document arrays and a real field named value distinct', () => {
    const table = sampleResultTable([{ value: 0 }, false, '', null]);
    expect(table.columns.map(column => column.id)).toEqual(['field:value', 'value']);
    expect(table.rows).toEqual([[0, undefined], [undefined, false], [undefined, ''], [undefined, null]]);
    expect(formatSampleCell('')).toBe('""');
    expect(formatSampleCell(false)).toBe('false');
    expect(formatSampleDuration(2.3)).toBe('2.3 ms');
    expect(formatSampleDuration(0)).toBe('0 ms');
    expect(formatSampleMetric({ label: '扫描索引键', value: 3000, unit: 'keys' })).toBe('3,000 keys');
    expect(formatSampleMetric({ label: '阶段', value: 'IXSCAN' })).toBe('IXSCAN');
  });
});
