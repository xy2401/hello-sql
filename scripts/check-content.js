import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfigFromFile } from 'vite';
import { createMarkdownRenderer } from 'vitepress';
import { manuals, products } from './product-docs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = path.join(root, 'docs');
const errors = [];

function walk(directory, predicate = () => true) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (directory === docs && ['.vitepress', 'public'].includes(entry.name)) return [];
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target, predicate) : predicate(target) ? [target] : [];
  });
}

function relative(file) { return path.relative(root, file).replaceAll('\\', '/'); }

// Match VitePress's clean URLs and heading IDs, including links written in raw HTML.
const { config } = await loadConfigFromFile(
  { command: 'serve', mode: 'development' }, path.join(docs, '.vitepress/config.ts'),
);
const renderer = await createMarkdownRenderer(docs, { ...config.markdown, highlight: () => '' });
const markdownFiles = walk(docs, (file) => file.endsWith('.md'));
const routes = new Map();
const links = [];
for (const file of markdownFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relativePath = path.relative(docs, file).replaceAll('\\', '/');
  const route = ('/' + relativePath).replace(/\/index\.md$/, '/').replace(/\.md$/, '');
  const html = renderer.render(content, { path: file, relativePath, cleanUrls: config.cleanUrls });
  routes.set(route, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])));
  for (const [tag, href] of html.matchAll(/<(?:a|img)\b[^<>]*?\s(?:href|src)=["']([^"'<>]+)["']/gi)) {
    if (!tag.includes('class="header-anchor"')) links.push({ route, href, from: relative(file) });
  }
  if (/无需\s*(Docker|容器)|复制到.*实验室|粘贴到.*实验室/.test(content)) {
    errors.push(`${relative(file)} 包含过时的 Live 引导文案`);
  }
}

function collectMenuLinks(items, from) {
  for (const item of items) {
    if (item.link) links.push({ route: '/', href: item.link, from });
    if (item.items) collectMenuLinks(item.items, from);
  }
}
collectMenuLinks(config.themeConfig.nav, '顶部导航');
for (const [prefix, items] of Object.entries(config.themeConfig.sidebar)) {
  collectMenuLinks(items, `${prefix} 侧栏`);
}

// The workbench links are loaded on demand and do not appear in rendered Markdown.
const sampleSyntax = JSON.parse(fs.readFileSync(path.join(docs, '.vitepress/theme/data/sampleSyntax.json'), 'utf8'));
const datasetIds = new Set();
for (const file of walk(path.join(docs, 'public/sample-data'), name => name.endsWith('.json'))) {
  const { id, examples } = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (datasetIds.has(id)) errors.push(`重复的数据集 ID：${id}`);
  datasetIds.add(id);
  const entries = sampleSyntax[id];
  if (!entries) {
    errors.push(`缺少案例章节目录：${id}`);
    continue;
  }
  const ids = new Set(examples.map(item => item.id));
  for (const key of Object.keys(entries)) if (!ids.has(key)) errors.push(`多余的案例章节：${id}/${key}`);
  for (const key of ids) {
    const from = `${id}/${key}`;
    const entry = entries[key];
    if (!entry?.label?.trim() || !/^\/products\/[^?#]+#[^#]+$/.test(entry.href)) {
      errors.push(`案例缺少章节名称、路径或锚点：${from}`);
      continue;
    }
    links.push({ route: '/', href: entry.href, from });
  }
}
for (const id of Object.keys(sampleSyntax)) if (!datasetIds.has(id)) errors.push(`多余的案例章节目录：${id}`);

let internalLinks = 0;
for (const { route, href, from } of links) {
  if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) continue;
  internalLinks++;
  const url = new URL(href, 'https://docs.invalid' + route);
  const target = decodeURIComponent(url.pathname);
  const fragment = decodeURIComponent(url.hash.slice(1));
  if (!routes.has(target)) {
    if (routes.has(target + '/')) errors.push(`${from} 目录链接缺少结尾的 /：${href}`);
    else if (!fs.statSync(path.join(docs, 'public', target), { throwIfNoEntry: false })?.isFile()) {
      errors.push(`${from} 链接不存在或大小写不符：${href}`);
    }
  } else if (fragment && !routes.get(target).has(fragment)) {
    errors.push(`${from} 章节不存在：${href}`);
  }
}

const profileData = fs.readFileSync(path.join(docs, '.vitepress/theme/data/databaseProfiles.ts'), 'utf8');
const guideData = fs.readFileSync(path.join(docs, '.vitepress/theme/data/databaseGuides.ts'), 'utf8');
const brandingData = fs.readFileSync(path.join(docs, '.vitepress/theme/data/databaseBranding.ts'), 'utf8');
const dataFolder = path.join(docs, '.vitepress/theme/data/additions');
const registry = fs.readFileSync(path.join(dataFolder, 'index.ts'), 'utf8');
function hasProductData(source, id) {
  if (!Object.hasOwn(manuals, id)) return source.includes(`${id}:`) || source.includes(`'${id}':`);
  const file = path.join(dataFolder, id + '.ts');
  if (!fs.existsSync(file) || !registry.includes(`from './${id}'`)) return false;
  const manual = fs.readFileSync(file, 'utf8');
  return manual.includes(`id: '${id}'`) && ['profile:', 'guide:', 'release:', 'connection:'].every(key => manual.includes(key));
}
for (const component of ['DatabaseProfile.vue', 'DatabaseCoreGuide.vue', 'DatabaseVersionGuide.vue']) {
  const file = path.join(docs, '.vitepress/theme/components', component);
  const content = fs.readFileSync(file, 'utf8');
  if (/<h2(?![^>]*\bid=)[^>]*>/.test(content)) errors.push(`${relative(file)} 包含没有锚点 id 的章节标题，产品页右侧目录会缺项`);
}
for (const file of markdownFiles.filter((item) => item.includes(`${path.sep}products${path.sep}`))) {
  const content = fs.readFileSync(file, 'utf8');
  for (const match of content.matchAll(/<DatabaseProfile id="([^"]+)"/g)) {
    if (!hasProductData(profileData, match[1])) {
      errors.push(`${relative(file)} 引用了不存在的数据库资料：${match[1]}`);
    }
  }
}

const productsDirectory = path.join(docs, 'products');
const databaseDirectories = products.map(product => path.join(productsDirectory, product));

const expectedProducts = 22 + Object.keys(manuals).length;
if (databaseDirectories.length !== expectedProducts) errors.push(`独立数据库目录数量应为 ${expectedProducts}，当前为 ${databaseDirectories.length}`);
for (const id of Object.keys(manuals)) {
  const folder = path.join(productsDirectory, id);
  if (!fs.existsSync(folder)) errors.push(`缺少产品目录 ${id}`);
  const example = path.join(folder, 'syntax/index.md');
  if (!fs.existsSync(example) || !fs.readFileSync(example, 'utf8').includes('{#example}')) errors.push(`${id} 缺少示例锚点`);
}
for (const directory of databaseDirectories) {
  const directoryName = path.basename(directory);
  const id = directoryName === 'mssqlserver' ? 'sql-server' : directoryName;
  for (const page of ['index.md', 'core-concepts.md', 'version/index.md', 'install.md', 'cli.md', 'syntax/index.md']) {
    if (!fs.existsSync(path.join(directory, page))) errors.push(`${relative(directory)} 缺少 ${page}`);
  }
  if (!hasProductData(guideData, id)) errors.push(`${relative(directory)} 缺少核心知识与版本资料`);
  if (!brandingData.includes(`${id}:`) && !brandingData.includes(`'${id}':`)) errors.push(`${relative(directory)} 缺少品牌注册信息`);
  if (!fs.existsSync(path.join(docs, 'public', 'logos', 'databases', `${id}.svg`))) errors.push(`${relative(directory)} 缺少本地 Logo`);
}

for (const id of ['pglite', 'surrealdb', 'indexeddb', 'wasm']) {
  if (!brandingData.includes(`${id}:`)) errors.push(`浏览器运行环境 ${id} 缺少品牌注册信息`);
}

const logoFiles = walk(path.join(docs, 'public', 'logos', 'databases'), (file) => file.endsWith('.svg'));
for (const file of logoFiles) {
  const svg = fs.readFileSync(file, 'utf8');
  if (/<script\b/i.test(svg) || /<(?:image|use)\b[^>]+(?:href|xlink:href)=["']https?:/i.test(svg)) errors.push(`${relative(file)} 包含脚本或远程资源`);
}

const forbiddenHeadings = ['主流关系型数据库', '主流 NoSQL：先选模型，再选产品', '数据库横向对比矩阵', '五个真实浏览器运行环境', '按问题域学习，而不是堆版本号', 'WASM 数据库统一工作台'];
for (const file of markdownFiles) {
  const headings = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => /^#{1,6}\s/.test(line));
  for (const phrase of forbiddenHeadings) if (headings.some((heading) => heading.includes(phrase))) errors.push(`${relative(file)} 仍包含待精简标题：${phrase}`);
}
for (const file of markdownFiles.filter((item) => item.includes(`${path.sep}products${path.sep}`))) {
  const content = fs.readFileSync(file, 'utf8');
  for (const match of content.matchAll(/<Database(?:CoreGuide|VersionGuide) id="([^"]+)"/g)) {
    if (!hasProductData(guideData, match[1])) {
      errors.push(`${relative(file)} 引用了不存在的数据库专题资料：${match[1]}`);
    }
  }
}

const requiredPages = [
  'index.md', 'reference/index.md', 'products/indexeddb/index.md', 'products/indexeddb/core-concepts.md',
  'products/indexeddb/version/index.md', 'products/indexeddb/local-first.md', 'products/indexeddb/sample-data-ops.md',
  'products/wasm/index.md', 'products/wasm/opfs.md', 'products/wasm/version/index.md',
  ...['sqlite', 'duckdb', 'pglite', 'surrealdb'].map(engine => `products/wasm/${engine}.md`),
  'playground/sqlite.md',
  'playground/duckdb.md', 'playground/pglite.md', 'playground/surrealdb.md', 'playground/indexeddb.md',
  'matrix/sql-dialects/index.md', 'matrix/browser-wasm.md', 'matrix/connection-strings.md',
  'reference/learn/index.md', 'reference/exercises/index.md', 'reference/examples/index.md', 'reference/projects/index.md',
  'reference/datasets/index.md', 'reference/datasets/operations.md', 'reference/datasets/more.md', 'reference/selection/index.md', 'matrix/compare.md',
  'reference/internals/index.md', 'reference/internals/joins.md', 'reference/internals/indexes.md', 'reference/internals/transactions.md',
];
for (const page of requiredPages) if (!fs.existsSync(path.join(docs, page))) errors.push(`缺少必需页面：docs/${page}`);

if (markdownFiles.length < 90) errors.push(`内容页面数量不足：${markdownFiles.length}`);

if (errors.length) {
  console.error(`内容检查失败（${errors.length} 项）：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`内容检查通过：${markdownFiles.length} 篇文档，${internalLinks} 个站内链接（含导航和章节），数据库资料引用完整。`);
