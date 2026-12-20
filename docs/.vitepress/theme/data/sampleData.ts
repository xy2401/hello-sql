export const SUPPORTED_SAMPLE_LANGUAGES = ['javascript', 'sql', 'json', 'cypher', 'cql', 'flux', 'redis'] as const;
export type SampleLanguage = (typeof SUPPORTED_SAMPLE_LANGUAGES)[number];
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type SampleStatus = 'passed' | 'skipped' | 'failed' | 'not-run';

export interface SampleExecutionMetric {
  label: string;
  value: string | number;
  unit?: string;
}

export interface SampleExecution {
  durationMs?: number;
  summary?: string;
  metrics?: SampleExecutionMetric[];
  plan?: string | JsonValue;
}

export interface SampleOperation {
  id: string;
  title: string;
  category: string;
  query: string;
  notes: string[];
  status: SampleStatus;
  operation?: string;
  namespace?: string;
  reason?: string;
  result?: JsonValue;
  execution?: SampleExecution;
  inputSha256?: string;
  outputSha256?: string;
}

export interface SampleDataset {
  schemaVersion: 1;
  id: string;
  title: string;
  description: string;
  language: SampleLanguage;
  defaultExampleId?: string;
  source: {
    label: string;
    url: string;
    recordedAt: string;
    engine: string;
    runId?: string;
    repository?: string;
    commit?: string;
    license?: string;
    licenseUrl?: string;
    manifestSha256?: string;
    recordedManifestSha256?: string;
    note?: string;
  };
  examples: SampleOperation[];
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (object(value)) return Object.values(value).every(isJsonValue);
  return false;
}

function validateSampleExecution(value: unknown, id: string): void {
  if (!object(value)) throw new Error(`执行计划格式无效：${id}`);
  const allowedKeys = new Set(['durationMs', 'summary', 'metrics', 'plan']);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) throw new Error(`执行计划包含未知字段 ${key}：${id}`);
  }
  if (value.durationMs !== undefined && (typeof value.durationMs !== 'number' || !Number.isFinite(value.durationMs) || value.durationMs < 0)) {
    throw new Error(`执行耗时无效：${id}`);
  }
  if (value.summary !== undefined && (typeof value.summary !== 'string' || !value.summary.trim())) {
    throw new Error(`执行计划摘要无效：${id}`);
  }
  if (value.metrics !== undefined) {
    if (!Array.isArray(value.metrics)) throw new Error(`执行指标无效：${id}`);
    for (const metric of value.metrics) {
      if (!object(metric) || typeof metric.label !== 'string' || !metric.label.trim()) {
        throw new Error(`执行指标名称无效：${id}`);
      }
      const validValue = (typeof metric.value === 'string' && metric.value.trim().length > 0)
        || (typeof metric.value === 'number' && Number.isFinite(metric.value));
      if (!validValue) throw new Error(`执行指标值无效：${id}`);
      if (metric.unit !== undefined && (typeof metric.unit !== 'string' || !metric.unit.trim())) {
        throw new Error(`执行指标单位无效：${id}`);
      }
    }
  }
  if (value.plan !== undefined) {
    if (value.plan === null || (typeof value.plan === 'string' && !value.plan.trim()) || !isJsonValue(value.plan)) {
      throw new Error(`执行计划内容无效：${id}`);
    }
  }
  const hasContent = value.durationMs !== undefined
    || value.summary !== undefined
    || (Array.isArray(value.metrics) && value.metrics.length > 0)
    || value.plan !== undefined;
  if (!hasContent) throw new Error(`执行计划信息为空：${id}`);
}

/** Validate a portable snapshot before rendering; a missing result is different from null. */
export function parseSampleDataset(value: unknown): SampleDataset {
  if (!object(value) || value.schemaVersion !== 1 || !SUPPORTED_SAMPLE_LANGUAGES.includes(String(value.language) as SampleLanguage)) {
    throw new Error('不支持的示例数据格式或查询语言。');
  }
  for (const key of ['id', 'title', 'description']) {
    if (typeof value[key] !== 'string' || !value[key]) throw new Error(`示例数据缺少 ${key}。`);
  }
  const source = value.source;
  if (!object(source) || !['label', 'url', 'recordedAt', 'engine'].every(key => typeof source[key] === 'string')) {
    throw new Error('示例数据缺少采集来源。');
  }
  for (const key of ['url', 'repository']) {
    if (source[key] && (typeof source[key] !== 'string' || !/^https?:\/\//i.test(source[key] as string))) throw new Error('采集来源必须使用 HTTP(S) 地址。');
  }
  if (source.licenseUrl && (typeof source.licenseUrl !== 'string' || !/^(?:https?:\/\/|\/(?!\/))/i.test(source.licenseUrl as string))) throw new Error('许可地址无效。');
  if (!Array.isArray(value.examples) || !value.examples.length) throw new Error('示例数据没有操作案例。');
  const ids = new Set<string>();
  for (const item of value.examples) {
    if (!object(item) || !['id', 'title', 'category', 'query'].every(key => typeof item[key] === 'string' && item[key])) {
      throw new Error('操作案例缺少名称、分类或查询语句。');
    }
    const id = item.id as string;
    if (ids.has(id)) throw new Error(`操作案例 ID 重复：${id}`);
    ids.add(id);
    if (!Array.isArray(item.notes) || !item.notes.every(note => typeof note === 'string')) throw new Error(`操作备注无效：${id}`);
    if (!['passed', 'skipped', 'failed', 'not-run'].includes(String(item.status))) throw new Error(`采集状态无效：${id}`);
    if (item.status === 'passed' && !Object.hasOwn(item, 'result')) throw new Error(`已采集操作缺少结果：${id}`);
    if (item.status !== 'passed' && Object.hasOwn(item, 'result')) throw new Error(`未通过的操作不能展示成功结果：${id}`);
    if (item.execution !== undefined) {
      if (item.status !== 'passed') throw new Error(`未通过的操作不能展示执行计划：${id}`);
      validateSampleExecution(item.execution, id);
    }
  }
  if (value.defaultExampleId !== undefined && !ids.has(String(value.defaultExampleId))) throw new Error('默认操作案例不存在。');
  return value as unknown as SampleDataset;
}

export interface SampleSupplement {
  datasetId: string;
  sourceRunId: string;
  engine: string;
  capturedAt: string;
  examples: Array<{ id: string; inputSha256: string; result: JsonValue; notes: string[] }>;
}

// Keep the archived batch intact. Only previously skipped expressions with the
// same source run and input digest can receive a separately verified result.
export function withSupplement(dataset: SampleDataset, supplement?: SampleSupplement): SampleDataset {
  if (!supplement) return dataset;
  const rows = new Map(supplement.examples.map(item => [item.id, item]));
  if (dataset.id !== supplement.datasetId || dataset.source.runId !== supplement.sourceRunId ||
      rows.size !== supplement.examples.length || !rows.size) throw new Error('补测与原始批次不一致。');
  const examples = dataset.examples.map(item => {
    const extra = rows.get(item.id);
    if (!extra) return item;
    if (item.status !== 'skipped' || !item.inputSha256 || item.inputSha256 !== extra.inputSha256 ||
        !isJsonValue(extra.result)) throw new Error('补测与原始语句不一致。');
    rows.delete(item.id);
    const { reason: _reason, ...original } = item;
    return { ...original, status: 'passed' as const, result: extra.result, notes: extra.notes };
  });
  if (rows.size) throw new Error('补测没有对应的原始语句。');
  return { ...dataset, examples };
}

export interface SampleTable {
  columns: Array<{ id: string; label: string }>;
  rows: Array<Array<JsonValue | undefined>>;
}

/** Preserve scalars, heterogeneous rows and nested JSON without flattening or coercion. */
export function sampleResultTable(result: JsonValue): SampleTable {
  const values = Array.isArray(result) ? result : [result];
  if (!values.length) return { columns: [], rows: [] };
  const fields = [...new Set(values.flatMap(value => object(value) ? Object.keys(value) : []))];
  const hasValues = !fields.length || values.some(value => !object(value));
  const columns = [
    ...fields.map(key => ({ id: `field:${key}`, label: key || '(空字段)' })),
    ...(hasValues ? [{ id: 'value', label: '值' }] : []),
  ];
  return {
    columns,
    rows: values.map(value => [
      ...fields.map(key => object(value) && Object.hasOwn(value, key) ? value[key] as JsonValue : undefined),
      ...(hasValues ? [!fields.length || !object(value) ? value : undefined] : []),
    ]),
  };
}

export function formatSampleCell(value: JsonValue | undefined): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return value === '' ? '""' : value;
  return JSON.stringify(value);
}

export function formatSampleDuration(durationMs: number): string {
  return `${Number(durationMs.toFixed(2))} ms`;
}

export function formatSampleMetric(metric: SampleExecutionMetric): string {
  const base = typeof metric.value === 'number' ? metric.value.toLocaleString('en-US') : metric.value;
  return metric.unit ? `${base} ${metric.unit}` : base;
}

export const sampleStatusLabels: Record<SampleStatus, string> = {
  passed: '已采集', skipped: '已跳过', failed: '采集失败', 'not-run': '未执行',
};
