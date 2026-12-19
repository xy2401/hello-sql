import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DefaultTheme } from 'vitepress';
import siteConfig from '../../docs/.vitepress/config';
import { buildTree, scan } from '../../docs/reference/internals/btree';
import { productGroups, recordedDatabases, sampleDataKey } from '../../docs/.vitepress/theme/data/databaseNavigation';
import { exercises, levels } from '../../docs/.vitepress/theme/data/exercises';
import { lessons } from '../../docs/.vitepress/theme/data/lessonExamples';
import { workbenchExample } from '../../docs/.vitepress/theme/runtime/workbenchExamples';
import type { EngineId } from '../../docs/.vitepress/theme/runtime/types';
import catalog from '../../docs/reference/examples/catalog.data';

const referenceSections = ['learn', 'exercises', 'examples', 'internals', 'datasets', 'projects', 'selection'];

describe('learning site links', () => {
  it('keeps PostgreSQL, MongoDB and Redis shortcuts alongside the complete categorized menu', () => {
    const featured = ['postgresql', 'mongodb', 'redis'];
    const groups = productGroups.map(({ title, items }) => ({
      text: title,
      items: items.map(db => ({ text: db.name, link: db.href })),
    }));
    expect(siteConfig.themeConfig?.nav).toMatchObject([
      ...featured.map(id => ({ link: `/products/${id}/` })),
      { text: '📦 数据库分类', items: groups },
      { text: '🧪 实验台', link: '/playground/' },
      { text: '⚖️ 对比矩阵', link: '/matrix/' },
      { text: '📚 参考资料', link: '/reference/', activeMatch: '^/reference/' },
    ]);
  });

  it('links to every learning section from the reference page and its sidebar', () => {
    const page = readFileSync('docs/reference/index.md', 'utf8');
    const links = [...referenceSections.map(name => `/reference/${name}/`), '/products/'];
    for (const link of links) {
      expect(page).toContain(`](${link})`);
      expect(existsSync(`docs${link}index.md`)).toBe(true);
    }
    expect(siteConfig.themeConfig?.sidebar).toMatchObject({
      '/reference/': [{ items: expect.arrayContaining(links.map(link => expect.objectContaining({ link }))) }],
    });
    for (const name of referenceSections) {
      expect(existsSync(join('docs', name)), name).toBe(false);
      expect(siteConfig.themeConfig?.sidebar).not.toHaveProperty(`/${name}/`);
    }
  });

  it('keeps product and reference section sidebars scoped to their own routes', () => {
    const sidebars = siteConfig.themeConfig?.sidebar;
    if (!sidebars || Array.isArray(sidebars)) throw new Error('Expected per-product sidebars');
    function collectLinks(items: DefaultTheme.SidebarItem[]): string[] {
      return items.flatMap(item => [...(item.link ? [item.link] : []), ...collectLinks(item.items ?? [])]);
    }
    for (const root of ['/products/indexeddb/', '/products/wasm/', '/reference/learn/', '/reference/internals/', '/reference/datasets/']) {
      const sidebar = sidebars[root];
      expect(sidebar, root).toBeDefined();
      const links = collectLinks(Array.isArray(sidebar) ? sidebar : sidebar.items);
      expect(links).toContain(root);
      for (const link of links) {
        expect(link.startsWith(root), link).toBe(true);
        expect(existsSync('docs' + link + (link.endsWith('/') ? 'index.md' : '.md')), link).toBe(true);
      }
    }
  });

  it('every recorded example resolves to its product page, including SQL Server', () => {
    const dir = 'docs/public/sample-data';
    expect(join('docs/reference/examples', catalog.watch)).toBe(join(dir, '*.json'));
    const files = readdirSync(dir).filter(name => name.endsWith('.json')).map(name => join(dir, name));
    const items = catalog.load(files);
    const counts = files.map(file => JSON.parse(readFileSync(file, 'utf8')).examples.length);
    expect(new Set(items.map(item => item.href)).size).toBe(counts.reduce((sum, n) => sum + n, 0));
    expect(new Set(items.map(item => item.brand))).toEqual(new Set(recordedDatabases.map(product => product.id)));
    for (const item of items) {
      const link = new URL(item.href, 'https://example.test');
      const db = recordedDatabases.find(product => product.id === item.brand)!;
      expect(link.pathname).toBe(db.link + '/sample-data-ops');
      expect(existsSync('docs' + link.pathname + '.md')).toBe(true);
      const source = JSON.parse(readFileSync(join(dir, sampleDataKey(db) + '.json'), 'utf8'));
      const record = source.examples.find((row: { id: string }) => row.id === link.searchParams.get('example'));
      expect(record.title).toBe(item.title);
      expect(item.hasPlan).toBe(record.execution?.plan !== undefined);
      expect(item.status).toBe(record.status);
    }
  });

  it('keeps lesson, exercise and workbench links valid', () => {
    const ids = new Set(exercises.map(task => task.id));
    expect(lessons).toHaveLength(20);
    expect(levels.map(level => exercises.filter(task => task.level === level).length)).toEqual([20, 25, 25, 15, 15]);
    expect(ids.size).toBe(100);
    for (const lesson of lessons) {
      const text = readFileSync('docs/reference/learn/' + lesson.id + '.md', 'utf8');
      expect(text).toContain(`<SqlLesson id="${lesson.id}"`);
      expect(workbenchExample('sqlite', lesson.id)?.sql).toBe(lesson.sql);
    }
    for (const directory of [...referenceSections.map(name => 'reference/' + name), 'matrix', 'playground', 'reference', 'products/indexeddb', 'products/wasm']) {
      const dir = join('docs', directory);
      for (const name of readdirSync(dir).filter(file => file.endsWith('.md'))) {
        const text = readFileSync(join(dir, name), 'utf8');
        for (const match of text.matchAll(/\/reference\/exercises\/\?id=([\w-]+)/g)) expect(ids.has(match[1]), match[0]).toBe(true);
        for (const match of text.matchAll(/\/playground\/([a-z]+)\?example=([\w-]+)/g)) {
          expect(workbenchExample(match[1] as EngineId, match[2]), match[0]).toBeDefined();
        }
      }
    }
  });
});

describe('tree visualizer', () => {
  it.each([2, 3, 4, 5])('preserves separator and range invariants at capacity %d', capacity => {
    const keys = Array.from({ length: 30 }, (_, i) => (i * 17) % 47);
    for (let count = 0; count <= keys.length; count++) {
      const sample = keys.slice(0, count);
      const { levels } = buildTree(sample, capacity);
      const sorted = sample.slice().sort((a, b) => a - b);
      expect(levels.at(-1)!.flatMap(page => page.keys)).toEqual(sorted);
      for (const level of levels) {
        for (const page of level) {
          expect(page.keys.length).toBeLessThanOrEqual(capacity);
          if (page.children.length) expect(page.children.length).toBe(page.keys.length + 1);
        }
      }
      for (const [a, b] of [[0, 0], [0, 46], [12, 26], [19, 19], [39, 48], [100, 120]]) {
        const result = scan(levels, a, b);
        expect(result.matches).toEqual(sorted.filter(key => key >= a && key <= b));
        if (a === b) expect(result.visited.size).toBe(levels.length);
      }
    }
  });
});
