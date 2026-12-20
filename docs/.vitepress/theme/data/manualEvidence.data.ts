import { fileURLToPath } from 'node:url';
import { manualResult, manuals, type ManualResult } from '../../../../scripts/manual-evidence.mjs';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
type Evidence = Partial<Record<string, ManualResult>>;

export declare const data: Evidence;
export default {
  watch: ['../../../../demos/*/manual/*', '../../../../scripts/manual-evidence.mjs'],
  load(): Evidence {
    const evidence: Evidence = {};
    for (const id of Object.keys(manuals)) {
      const record = manualResult(root, id);
      if (record) evidence[id] = record;
    }
    return evidence;
  },
};
