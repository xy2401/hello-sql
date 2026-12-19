import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recordedDatabases, sampleDataKey } from '../../docs/.vitepress/theme/data/databaseNavigation';
import { parseSampleDataset } from '../../docs/.vitepress/theme/data/sampleData';
import { sampleSelection, sampleUrl, type SampleLinks } from '../../docs/.vitepress/theme/data/sampleNavigation';
import syntax from '../../docs/.vitepress/theme/data/sampleSyntax.json';

const links: Record<string, SampleLinks> = syntax;
const samples = recordedDatabases.map(product => {
  const source = readFileSync(`docs/public/sample-data/${sampleDataKey(product)}.json`, 'utf8');
  return { product, dataset: parseSampleDataset(JSON.parse(source)) };
});

describe('recorded example navigation', () => {
  it('pairs every dataset and operation with a labeled, product-specific chapter', () => {
    expect(Object.keys(links).sort()).toEqual(samples.map(row => row.dataset.id).sort());
    for (const { product, dataset } of samples) {
      const chapters = links[dataset.id];
      expect(Object.keys(chapters).sort()).toEqual(dataset.examples.map(item => item.id).sort());
      for (const item of dataset.examples) {
        const { label, href } = chapters[item.id];
        const [path, anchor] = href.split('#');
        expect(label.trim()).not.toBe('');
        if (item.id === '08-opfs-worker-sync-access-handle') expect(path).toBe('/products/wasm/opfs');
        else expect(path.startsWith(product.link + '/syntax/'), href).toBe(true);
        expect(readFileSync('docs' + path + '.md', 'utf8'), href).toContain(`{#${anchor}}`);
      }
    }
  });

  it('keeps Keyset, OFFSET, SET<TEXT>, MergeTree and post-update reads out of generic write links', () => {
    const pagination = [
      ['clickhouse-samples', '01-sparse-pk-keyset-pagination'],
      ['cockroachdb-samples', '01-covering-storing-keyset'],
      ['couchdb-samples', '02-mango-keyset-cursor'],
      ['mariadb-samples', '01-null-safe-keyset'],
      ['mssqlserver-samples', '01-or-keyset-pagination'],
      ['mysql-samples', '01-null-safe-keyset-pagination'],
      ['neo4j-samples', '01-range-index-keyset-cursor'],
      ['oracle-samples', '01-empty-string-decode-keyset'],
      ['postgres-samples', '01-keyset-pagination'],
      ['sqlite-samples', '01-keyset-nulls-last'],
      ['tidb-samples', '01-null-safe-keyset'],
    ];
    for (const [dataset, id] of pagination) {
      expect(links[dataset][id].href).toMatch(/\/syntax\/queries#pagination$/);
    }
    expect(links['mongo-samples']['21-find-updated-movie'].href).toBe('/products/mongodb/syntax/queries#filter');
    expect(links['scylladb-samples']['07-writetime-and-collection-meta'].href).toBe('/products/scylladb/syntax/queries#json');
    expect(links['clickhouse-samples']['08-replacing-mergetree-argmax']).toEqual({
      href: '/products/clickhouse/syntax/writes#upsert', label: 'ReplacingMergeTree 去重读取',
    });
  });

  it('round-trips all available views and clears unsupported ones without losing other URL state', () => {
    for (const { product, dataset } of samples) {
      const base = `https://docs.test/sql${product.link}/sample-data-ops`;
      for (const item of dataset.examples) {
        for (const requested of ['table', 'json', 'plan'] as const) {
          const url = sampleUrl(base + '?from=guide&view=plan&example=prior#results', item, requested);
          const expected = item.status !== 'passed' || (requested === 'plan' && item.execution?.plan === undefined)
            ? 'table' : requested;
          expect(url.pathname).toBe('/sql' + product.link + '/sample-data-ops');
          expect(url.hash).toBe('#results');
          expect(url.searchParams.get('from')).toBe('guide');
          expect(url.searchParams.get('example')).toBe(item.id);
          expect(url.searchParams.get('view')).toBe(expected === 'table' ? null : expected);
          expect(sampleSelection(dataset, url.searchParams)).toEqual({ id: item.id, view: expected });
        }
      }
    }
  });

  it('clears an empty selection and handles invalid links on initial load', () => {
    const dataset = samples[0].dataset;
    const url = sampleUrl('https://docs.test/?example=missing&view=plan', undefined, 'plan');
    expect(url.search).toBe('');
    expect(sampleSelection(dataset, new URLSearchParams('example=missing&view=unknown'))).toEqual({
      id: dataset.defaultExampleId ?? dataset.examples[0].id, view: 'table',
    });
  });
});
