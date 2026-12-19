import { describe, expect, it } from 'vitest';
import { databaseProfiles } from '../../docs/.vitepress/theme/data/databaseProfiles';
import { databaseGuides } from '../../docs/.vitepress/theme/data/databaseGuides';
import { dockerCatalogById } from '../../docs/.vitepress/theme/data/dockerCatalog';
import { dockerEvidence } from '../../docs/.vitepress/theme/data/dockerEvidence';
import { connectionStringProfiles } from '../../docs/.vitepress/theme/data/connectionStrings';
import { defaultSources, engineCatalog, engineOrder } from '../../docs/.vitepress/theme/data/engineCatalog';
import { databaseBrands, databaseLogoPath, databaseProductBrandIds } from '../../docs/.vitepress/theme/data/databaseBranding';
import { allDatabases, handbookEntries, productGroups, recordedDatabases } from '../../docs/.vitepress/theme/data/databaseNavigation';
import { manuals } from '../../docs/.vitepress/theme/data/additions';
import fs from 'node:fs';
import path from 'node:path';

describe('database catalog', () => {
  it('registers all five browser engines', () => {
    expect(engineOrder).toEqual(['sqlite', 'duckdb', 'pglite', 'surrealdb', 'indexeddb']);
    for (const id of engineOrder) {
      expect(engineCatalog[id].description.length).toBeGreaterThan(12);
      expect(defaultSources[id].length).toBeGreaterThan(30);
      expect(databaseBrands[engineCatalog[id].brandId]).toBeDefined();
    }
  });

  it('keeps navigation, profiles and local brand assets in sync', () => {
    const navigationIds = allDatabases.map((item) => item.id).sort();
    expect(navigationIds).toEqual(Object.keys(databaseProfiles).sort());
    expect([...databaseProductBrandIds].sort()).toEqual(Object.keys(databaseProfiles).sort());
    for (const id of Object.keys(databaseBrands) as Array<keyof typeof databaseBrands>) {
      const asset = databaseLogoPath(id).replace(/^\//, 'docs/public/');
      expect(fs.existsSync(path.resolve(process.cwd(), asset)), `${id} should have a local SVG`).toBe(true);
      const svg = fs.readFileSync(asset, 'utf8');
      expect(svg, `${id} should use artwork instead of a text badge`).not.toMatch(/<text\b/i);
      expect(svg, `${id} should render offline`).not.toMatch(/<script\b|\bhref=["'](?!#|data:image\/png;base64,)|url\(\s*["']?(?:https?:)?\/\//i);
    }
  });

  it('keeps product profiles decision-complete', () => {
    expect(Object.keys(databaseProfiles)).toHaveLength(36);
    for (const profile of Object.values(databaseProfiles)) {
      expect(profile.transactions).toHaveLength(3);
      expect(profile.indexes).toHaveLength(3);
      expect(profile.scaling).toHaveLength(3);
      expect(profile.deployment).toHaveLength(3);
      expect(profile.useCases).toHaveLength(3);
      expect(profile.limitations).toHaveLength(3);
      expect(profile.recommendation.length).toBeGreaterThan(20);
    }
  });

  it('does not claim unsupported server databases are live', () => {
    const live = Object.values(databaseProfiles).filter((profile) => profile.liveEngine).map((profile) => profile.id);
    expect(live.sort()).toEqual(['duckdb', 'indexeddb', 'postgresql', 'sqlite', 'surrealdb']);
  });

  it('loads the existing snapshots by product ID, including IndexedDB', () => {
    for (const db of recordedDatabases) {
      expect(dockerCatalogById[db.id]?.name).toBe(db.name);
      for (const kind of ['inventory', 'session', 'assert'] as const) {
        expect(dockerEvidence(db.id, kind), db.id + '/' + kind).toMatch(/^---\r?\n/);
      }
    }
    expect(dockerCatalogById.indexeddb?.status).toBe('unsupported');
    expect(dockerEvidence('indexeddb', 'assert')).toContain('status: unsupported');
  });

  it('groups database handbooks by their primary use', () => {
    const matchingIds = (name: string) => productGroups.find(group => group.title === name)
      ?.items.map(item => item.id).sort();
    expect(matchingIds('通用关系型')).toEqual(['firebird', 'mariadb', 'mysql', 'oracle', 'postgresql', 'sql-server']);
    expect(matchingIds('嵌入式关系型')).toEqual(['h2', 'hsqldb', 'sqlite']);
    expect(matchingIds('分布式 SQL')).toEqual(['cockroachdb', 'oceanbase', 'tidb', 'yugabytedb']);
    expect(matchingIds('时序数据库')).toEqual(['influxdb', 'iotdb', 'timescaledb']);
    expect(matchingIds('分析型数据库')).toEqual(['clickhouse', 'doris', 'duckdb', 'starrocks']);
    expect(matchingIds('全文搜索引擎')).toEqual(['elasticsearch', 'opensearch']);
    expect(matchingIds('向量数据库')).toEqual(['milvus', 'qdrant']);
    expect(matchingIds('宽列数据库')).toEqual(['cassandra', 'hbase', 'scylladb']);
    expect(matchingIds('键值存储')).toEqual(['leveldb', 'redis', 'rocksdb', 'valkey']);
    expect(matchingIds('文档数据库')).toEqual(['couchdb', 'mongodb']);
    expect(matchingIds('图数据库')).toEqual(['neo4j']);
    expect(matchingIds('多模型数据库')).toEqual(['surrealdb']);
  });

  it('groups both independent handbooks under browser storage', () => {
    expect(productGroups.find(group => group.title === '浏览器存储')?.items).toEqual([
      { id: 'indexeddb', name: 'IndexedDB', href: '/products/indexeddb/' },
      { id: 'wasm', name: '*-WASM', href: '/products/wasm/' },
    ]);
    expect(handbookEntries.map(item => item.id).sort()).toEqual([
      ...allDatabases.map(db => db.id), 'wasm',
    ].sort());
    expect(productGroups.flatMap(group => group.items.map(item => item.href)).sort())
      .toEqual(handbookEntries.map(item => item.href).sort());
    for (const { href } of handbookEntries) {
      const file = 'docs' + href + (href.endsWith('/') ? 'index.md' : '.md');
      expect(fs.existsSync(file), file).toBe(true);
    }
  });

  it('separates product manuals, runnable engines and real sample datasets', () => {
    const documented = Object.keys(manuals).sort();
    const recorded = recordedDatabases.map(product => product.id);
    expect(recorded).toHaveLength(22);
    for (const { id, link } of recordedDatabases) {
      expect(fs.readFileSync('docs' + link + '/docker-tooling.md', 'utf8')).toContain(`<DockerTooling product="${id}"`);
    }
    expect(documented).toHaveLength(14);
    const catalog = fs.readdirSync('docs/products', { withFileTypes: true }).filter(dir => dir.isDirectory());
    expect(catalog.map(dir => `/products/${dir.name}/`).sort()).toEqual(handbookEntries.map(entry => entry.href).sort());
    for (const [id, manual] of Object.entries(manuals)) {
      expect(recorded).not.toContain(id);
      expect(manual.profile.id).toBe(id);
      expect(manual.connection.id).toBe(id);
      expect(manual.source).toMatch(/^https:\/\//);
      const dir = 'docs/products/' + id;
      expect(fs.existsSync(dir + '/version/' + manual.release.slug + '.md')).toBe(true);
      expect(fs.readFileSync(dir + '/syntax/index.md', 'utf8')).toContain('{#example}');
      expect(fs.readFileSync(dir + '/index.md', 'utf8')).not.toContain('./docker-tooling');
      expect(fs.readFileSync(dir + '/index.md', 'utf8')).toContain('<DatabaseProfile id="' + id + '"');
    }
  });

  it('provides core concepts and version guidance for every database', () => {
    expect(Object.keys(databaseGuides).sort()).toEqual(Object.keys(databaseProfiles).sort());
    for (const guide of Object.values(databaseGuides)) {
      expect(guide.goals).toHaveLength(3);
      expect(guide.concepts).toHaveLength(3);
      expect(guide.versions).toHaveLength(3);
      expect(guide.upgradeFocus).toHaveLength(3);
      expect(guide.officialReleaseNotes).toMatch(/^https:\/\//);
      for (const concept of guide.concepts) expect(concept.points).toHaveLength(3);
    }
  });

  it('compares connection details for every database', () => {
    expect(connectionStringProfiles.map((profile) => profile.id).sort()).toEqual(Object.keys(databaseProfiles).sort());
    for (const profile of connectionStringProfiles) {
      expect(profile.example.length).toBeGreaterThan(8);
      expect(profile.tls.length).toBeGreaterThan(2);
      expect(profile.namespace.length).toBeGreaterThan(3);
      expect(profile.note.length).toBeGreaterThan(12);
      expect(profile.docs).toMatch(/^https:\/\//);
    }
  });
});
