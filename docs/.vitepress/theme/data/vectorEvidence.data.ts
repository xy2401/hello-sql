import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { vectorWatch } from '../../plugins/watchVectorEvidence';
import { engines, vectorResult, type VectorResult } from '../../../../scripts/vector-evidence.mjs';

type Film = { key: number; title: string; year: number; score: number };
type Query = { row: number; key: number; title: string; year: number; top: Film[]; recent: Film[] };
type Evidence = {
  queries: Query[];
  dataset: { sha256: string; bytes: number };
  records: Partial<Record<string, VectorResult>>;
  totals: { products: number; modes: number; rankings: number; timed: number; samples: number; approximate: number };
};

const root = fileURLToPath(new URL('../../../../', import.meta.url));
export declare const data: Evidence;
export default {
  watch: vectorWatch.map(pattern => '../../../../' + pattern),
  load(): Evidence {
    const { queries, dataset } = JSON.parse(fs.readFileSync(root + 'demos/vectors/movie-reference.json', 'utf8'));
    const records: Evidence['records'] = {};
    const totals = { products: 0, modes: 0, rankings: 0, timed: 0, samples: 0, approximate: 0 };
    for (const id of Object.keys(engines)) {
      const result = vectorResult(root, id);
      if (!result) continue;
      records[id] = result;
      totals.products++;
      if (result.reports) {
        totals.timed++;
        if (result.reports.some(report => !report.exact)) totals.approximate++;
        totals.modes += new Set(result.reports.map(item => item.mode)).size;
        for (const report of result.reports) {
          totals.rankings += report.queries.length;
          totals.samples += report.count;
        }
      } else if (result.ranking) {
        totals.modes++;
        totals.rankings += result.ranking.length;
      }
    }
    return { queries, dataset, records, totals };
  },
};
