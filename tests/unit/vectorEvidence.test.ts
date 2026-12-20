import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DefaultTheme } from 'vitepress';
import siteConfig from '../../docs/.vitepress/config';
import { allDatabases } from '../../docs/.vitepress/theme/data/databaseNavigation';
import { vectorProducts } from '../../docs/.vitepress/theme/data/vectorProducts';
import { engines, vectorTask, vectorResult } from '../../scripts/vector-evidence.mjs';

const root = resolve('.');
const raw = (id: string) => {
  const file = vectorTask(root, id).sourceFile + '.example.json';
  return JSON.parse(readFileSync(file, 'utf8')).programResult.stdout as string;
};

describe('向量产品入口', () => {
  it('保留现有产品分类，每个专题侧栏只指向自己的页面与六个真实章节', () => {
    const sidebar = siteConfig.themeConfig?.sidebar;
    if (!sidebar || Array.isArray(sidebar)) throw Error('Missing product sidebars');
    const links = (items: DefaultTheme.SidebarItem[]): string[] =>
      items.flatMap(item => [...(item.link ? [item.link] : []), ...links(item.items ?? [])]);
    expect(new Set(vectorProducts.map(item => item.id)).size).toBe(26);
    for (const product of vectorProducts) {
      const base = '/products/' + product.slug;
      expect(allDatabases.find(db => db.id === product.id)?.link).toBe(base);
      const group = sidebar[base + '/'];
      const entries = links(Array.isArray(group) ? group : group.items);
      const doc = readFileSync('docs' + base + '/vectors.md', 'utf8');
      const index = readFileSync('docs' + base + '/index.md', 'utf8');
      expect(index).toContain('](./vectors)');
      expect(entries).toContain(base + '/vectors');
      for (const name of ['storage', 'query', 'distance', 'index', 'hybrid', 'movies']) {
        expect(doc).toContain('{#' + name + '}');
        expect(entries).toContain(base + '/vectors#' + name);
      }
      expect(doc.includes('<VectorEvidence product="' + product.slug + '"')).toBe(Object.hasOwn(engines, product.slug));
    }
  });
});

describe('电影向量实测', () => {
  it('核对每一份原始记录、来源、查询与过滤范围', () => {
    expect(Object.keys(engines)).toHaveLength(25);
    let combos = 0, timings = 0;
    for (const id in engines) {
      const record = vectorResult(root, id);
      if (!record) throw new Error('Missing vector result: ' + id);
      const product = vectorProducts.find(entry => entry.slug === id);
      expect(product).toBeDefined();
      expect(record.sourceFile.split('/').slice(0, 3)).toEqual(['demos', product?.id, 'vectors']);
      expect(record.execution).toMatch(/^(local-wsl|github-actions)$/);
      expect(record.imageRef).toMatch(/@sha256:[a-f0-9]{64}$/);
      if (record.reports) {
        combos += record.reports.length / 2;
        for (const report of record.reports) {
          expect(report.queries).toHaveLength(4);
          expect(report.count).toBe(20);
          expect(report.p50).toBeGreaterThan(0);
          expect(report.p95).toBeGreaterThanOrEqual(report.p50);
          if (report.exact) expect(report.recall).toBe(1);
          timings += report.count;
        }
      } else {
        expect(record.ranking).toHaveLength(8);
        combos++;
      }
    }
    expect(combos).toBe(33);
    expect(timings).toBe(720);
  });

  it('普通 SQL 精算只标记 MySQL 与 SQL Server，保留全部坐标且不声称向量索引实测', () => {
    const ordinary = Object.keys(engines).filter(id => vectorResult(root, id)?.method === 'ordinary-sql');
    expect(ordinary.sort()).toEqual(['mssqlserver', 'mysql']);
    expect(engines).not.toHaveProperty('scylladb');
    for (const id of ordinary) {
      const record = vectorResult(root, id)!;
      expect(record.ranking).toHaveLength(8);
      expect(record.reports).toBeUndefined();
      const sql = readFileSync(record.sourceFile, 'utf8');
      expect(sql).toContain(id === 'mysql' ? 'JSON_TABLE(' : 'OPENJSON(');
      expect(sql).toMatch(/CHECK \(dimensions = 2048\)/);
      expect(readFileSync('docs/products/' + id + '/vectors.md', 'utf8')).toContain('普通 SQL 精算');
    }
  });

  it('拒绝伪造表规模、改动名次和遗漏过滤结果', () => {
    const task = vectorTask(root, 'duckdb');
    const lines = raw('duckdb').trim().split(/\r?\n/);
    for (const invalid of [
      ['0,0', ...lines.slice(1)],
      [lines[0], lines[2], lines[1], ...lines.slice(3)],
      lines.slice(0, -1),
    ]) expect(() => task.parse(invalid.join('\n'))).toThrow();
    expect(() => task.assertOutput(raw('duckdb'), 'Runtime error: incomplete')).toThrow();
  });

  it('计时、索引状态与模式都必须真实存在，重复电影不得重复计分', () => {
    const task = vectorTask(root, 'qdrant');
    const record = JSON.parse(raw('qdrant'));
    const run = () => task.parse(JSON.stringify(record));
    const indexed = record.details.indexed;
    record.details.indexed = 0;
    expect(run).toThrow();
    record.details.indexed = indexed;
    const sample = record.modes.hnsw[0];
    const duration = sample.ms.pop();
    expect(run).toThrow();
    sample.ms.push(duration);
    sample.top[1] = sample.top[0];
    expect(run).toThrow();
    delete record.modes.hnsw;
    expect(run).toThrow();
  });
});
