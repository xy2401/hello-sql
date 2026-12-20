import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { recordedDatabases, sampleDataKey } from '../../.vitepress/theme/data/databaseNavigation';
import { mongoSearch } from '../../.vitepress/theme/data/mongoSearch';
import { parseSampleDataset, withSupplement } from '../../.vitepress/theme/data/sampleData';

// Ship only searchable metadata. A result or a plan loads on its own product page.
function load(files: string[]) {
  const sources = new Map(files.map(file => [basename(file, '.json'), file]));
  return recordedDatabases.flatMap(db => {
    const file = sources.get(sampleDataKey(db));
    if (!file) throw new Error(`找不到 ${db.name} 的示例数据`);
    const dataset = parseSampleDataset(JSON.parse(readFileSync(file, 'utf8')));
    const effective = withSupplement(dataset, db.id === 'mongodb' ? mongoSearch : undefined);
    return dataset.examples.map((item, index) => ({
      supplemented: item.status === 'skipped' && effective.examples[index].status === 'passed',
      brand: db.id, product: db.name, title: item.title, category: item.category,
      language: dataset.language, status: item.status, hasPlan: item.execution?.plan !== undefined,
      keywords: [...new Set(item.query.toLowerCase().match(/[a-z][a-z_0-9]{2,}/g))].join(' '),
      href: db.link + '/sample-data-ops?example=' + encodeURIComponent(item.id),
    }));
  });
}

export declare const data: ReturnType<typeof load>;
export default { watch: '../../public/sample-data/*.json', load };
