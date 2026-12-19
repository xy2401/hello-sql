import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Manual import only: the SQL site's build never reads a sibling repository.
const project = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.length !== 2 || !/^[a-z0-9-]+\.json$/.test(args[1])) {
  throw new Error('Usage: node scripts/sync-sql-samples.mjs <compose-samples-directory> <target-filename.json>');
}
const sourceRoot = fs.realpathSync(path.resolve(args[0]));
const targetFilename = args[1];

function sourceFile(relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative)) throw new Error(`Invalid source path: ${relative}`);
  const file = fs.realpathSync(path.resolve(sourceRoot, relative));
  if (!file.toLowerCase().startsWith((sourceRoot + path.sep).toLowerCase()) || !fs.statSync(file).isFile()) {
    throw new Error(`Source path escapes dataset: ${relative}`);
  }
  return file;
}

const read = relative => fs.readFileSync(sourceFile(relative), 'utf8');
const json = relative => JSON.parse(read(relative));
const hash = relative => crypto.createHash('sha256').update(fs.readFileSync(sourceFile(relative))).digest('hex');

const meta = json('meta.json');
const summary = json(meta.summary);
if (meta.outputFormat !== 'json' || summary.status !== 'completed') {
  throw new Error(`Expected completed SQL JSON snapshots for ${meta.id}`);
}
if (meta.files.length !== summary.cases.length) {
  throw new Error('Manifest and recorded case counts differ.');
}
if (hash('meta.json') !== summary.metaSha256) {
  throw new Error('meta.json changed since recording.');
}
if (hash(meta.runScript) !== summary.runnerSha256) {
  throw new Error('Runner script changed since recording.');
}
if (meta.importScript && summary.seedSha256 && hash(meta.importScript) !== summary.seedSha256) {
  throw new Error('Seed script changed since recording.');
}

const ids = new Set();
const examples = meta.files.map(item => {
  if (ids.has(item.id)) throw new Error(`Duplicate case: ${item.id}`);
  ids.add(item.id);
  const record = summary.cases.find(candidate => candidate.id === item.id);
  if (!record || record.input !== path.basename(item.input)) {
    throw new Error(`Missing recording: ${item.id}`);
  }
  if (hash(item.input) !== record.inputSha256) {
    throw new Error(`Input hash mismatch: ${item.id}`);
  }
  const example = {
    id: item.id,
    title: item.title,
    category: item.category,
    notes: item.notes,
    query: read(item.input),
    status: record.status,
    operation: item.operation,
    namespace: item.namespace,
    inputSha256: record.inputSha256,
  };
  if (record.status === 'passed') {
    if (record.output !== path.basename(item.output) || hash(item.output) !== record.outputSha256) {
      throw new Error(`Output hash mismatch: ${item.id}`);
    }
    example.result = json(item.output);
    example.outputSha256 = record.outputSha256;
    if (record.execution) {
      const execution = { ...record.execution };
      if (record.planOutput) {
        const planRel = path.posix.join('output', record.planOutput);
        if (hash(planRel) !== record.planSha256) throw new Error(`Plan hash mismatch: ${item.id}`);
        execution.plan = record.planFormat === 'json' ? json(planRel) : read(planRel).trimEnd();
      }
      example.execution = execution;
    }
  } else {
    example.reason = record.reason || '本次采集未生成成功结果。';
  }
  return example;
});

const bundleLanguage = meta.language || 'sql';
if (!['sql', 'json', 'javascript', 'cypher', 'cql', 'flux', 'redis'].includes(bundleLanguage)) {
  throw new Error(`Unsupported sample bundle language: ${bundleLanguage}`);
}

const bundle = {
  schemaVersion: 1,
  id: meta.id,
  title: meta.title,
  description: meta.description,
  language: bundleLanguage,
  defaultExampleId: meta.defaultExampleId || examples[0].id,
  source: {
    label: `Hello Docker · ${meta.title}`,
    url: meta.engineUrl || `https://github.com/xy2401/hello-docker/tree/main/compose/${meta.id}`,
    recordedAt: summary.generatedAt,
    engine: summary.database.engine,
    runId: summary.runId,
    license: 'MIT',
    manifestSha256: hash('meta.json'),
    recordedManifestSha256: summary.metaSha256,
    note: '所有输入语句、查询结果、实测执行计划与种子/运行脚本均已按本次容器采集记录核对 SHA-256。',
  },
  examples,
};

const outputDir = path.join(project, 'docs/public/sample-data');
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, targetFilename), JSON.stringify(bundle, null, 2) + '\n');
console.log(JSON.stringify({
  id: bundle.id,
  engine: bundle.source.engine,
  examples: examples.length,
  withPlans: examples.filter(item => item.execution?.plan).length,
  output: `docs/public/sample-data/${targetFilename}`,
}));
