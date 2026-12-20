import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mongoSearch, movieRecommendations } from '../../docs/.vitepress/theme/data/mongoSearch';
import { parseSampleDataset, withSupplement } from '../../docs/.vitepress/theme/data/sampleData';
import { sampleSelection } from '../../docs/.vitepress/theme/data/sampleNavigation';

const raw = parseSampleDataset(JSON.parse(readFileSync('docs/public/sample-data/mongodb.json', 'utf8')));

describe('MFlix 官方数据补测', () => {
  it('保留原始批次，仅在展示时合并两个通过核验的结果', () => {
    const view = withSupplement(raw, mongoSearch);
    expect(raw.examples.filter(row => row.status === 'skipped')).toHaveLength(2);
    expect(view.examples.filter(row => row.status === 'passed')).toHaveLength(22);
    expect(view.examples.filter(row => row.execution?.plan)).toHaveLength(10);
    expect(view.examples.find(row => row.id === '16-vector-search')?.result).toHaveLength(5);
    expect(sampleSelection(view, new URLSearchParams('example=16-vector-search&view=json')).view).toBe('json');
    expect(movieRecommendations).toHaveLength(5);
    expect(movieRecommendations[0].title).toBe('TRON');
    expect(movieRecommendations.some(row => row.title === 'The Matrix')).toBe(false);
    expect(new Set(movieRecommendations.map(row => row.title + row.year)).size).toBe(5);
  });

  it('拒绝错配的批次、输入、覆盖已有结果或重复补测', () => {
    expect(() => withSupplement(raw, { ...mongoSearch, sourceRunId: 'another' })).toThrow();
    const [first] = mongoSearch.examples;
    for (const examples of [
      [first, first], [{ ...first, inputSha256: '0'.repeat(64) }], [{ ...first, id: 'missing' }],
      [{ ...first, id: raw.examples[0].id, inputSha256: raw.examples[0].inputSha256! }],
    ]) expect(() => withSupplement(raw, { ...mongoSearch, examples })).toThrow();
  });
});
