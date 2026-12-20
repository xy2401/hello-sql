import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { engines, vectorResult, type VectorResult } from '../../../../scripts/vector-evidence.mjs';

type Film = { key: number; title: string; year: number; score: number };
type Query = { row: number; key: number; title: string; year: number; top: Film[]; recent: Film[] };
type Evidence = {
  queries: Query[];
  dataset: { sha256: string; bytes: number };
  records: Partial<Record<string, VectorResult>>;
};

const root = fileURLToPath(new URL('../../../../', import.meta.url));
export declare const data: Evidence;
export default {
  watch: [
    '../../../../demos/*/vectors/*', '../../../../demos/vectors/*',
    '../../../../demos/milvus/manual/embedEtcd.yaml', '../../../../scripts/vector-evidence.mjs',
    '../../../../scripts/shared-capture/vectors/*',
  ],
  load(): Evidence {
    const { queries, dataset } = JSON.parse(fs.readFileSync(root + 'demos/vectors/movie-reference.json', 'utf8'));
    const records: Evidence['records'] = {};
    for (const id of Object.keys(engines)) {
      const result = vectorResult(root, id);
      if (result) records[id] = result;
    }
    return { queries, dataset, records };
  },
};
