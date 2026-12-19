import { expect, test } from '@playwright/test';

const WORKBENCH_SAMPLES = [
  {
    route: 'products/indexeddb/sample-data-ops',
    heading: 'IndexedDB 示例数据操作',
    languageBadge: 'JavaScript ·',
    planMarker: 'Headless Chrome',
  },
  {
    route: 'products/oracle/sample-data-ops',
    heading: 'Oracle Database 示例数据操作',
    languageBadge: 'SQL ·',
    planMarker: 'Plan hash value',
  },
  {
    route: 'products/opensearch/sample-data-ops',
    heading: 'OpenSearch 示例数据操作',
    languageBadge: 'JSON DSL ·',
    planMarker: 'lucene_shard_time_ms',
  },
  {
    route: 'products/neo4j/sample-data-ops',
    heading: 'Neo4j 示例数据操作',
    languageBadge: 'Cypher ·',
    planMarker: 'Planner COST',
  },
  {
    route: 'products/influxdb/sample-data-ops',
    heading: 'InfluxDB 示例数据操作',
    languageBadge: 'Flux ·',
    planMarker: 'TotalDuration_ns',
  },
  {
    route: 'products/valkey/sample-data-ops',
    heading: 'Valkey 示例数据操作',
    languageBadge: 'CLI 命令 ·',
    planMarker: 'COMMANDLOG SLOW',
  },
  {
    route: 'products/scylladb/sample-data-ops',
    heading: 'ScyllaDB 示例数据操作',
    languageBadge: 'CQL ·',
    planMarker: 'Tracing session:',
  },
] as const;

test('all 7 multi-model query languages render table, JSON, and execution plan views without errors', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  for (const item of WORKBENCH_SAMPLES) {
    await page.goto(item.route);
    await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
    await expect(page.locator('.sample-recording')).toContainText('已采集 8 / 8');
    await expect(page.locator('.sample-pane-label').first()).toContainText(item.languageBadge);
    await expect(page.locator('.sample-result-table tbody tr').first()).toBeVisible();

    await page.getByRole('button', { name: '执行计划' }).click();
    await expect(page.getByLabel('查询执行计划（只读）')).toContainText(item.planMarker);

    await page.getByRole('button', { name: 'JSON', exact: true }).click();
    await expect(page.getByLabel('完整查询结果 JSON（只读）')).toContainText('[');

    await page.getByRole('button', { name: '下一个操作' }).click();
    await page.getByRole('button', { name: '表格' }).click();
    await expect(page.locator('.sample-result-table tbody tr').first()).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});

test('syntax destinations and share URLs follow the selected operation and view', async ({ page }) => {
  await page.goto('products/postgresql/sample-data-ops?example=01-keyset-pagination');
  await expect(page.getByRole('link', { name: '行值游标分页 →' })).toHaveAttribute('href', /\/products\/postgresql\/syntax\/queries#pagination$/);

  await page.goto('products/mongodb/sample-data-ops?example=01-list-movies&view=plan');
  const views = page.getByRole('group', { name: '结果视图' });
  await expect(views.getByRole('button', { name: '执行计划' })).toHaveAttribute('aria-pressed', 'true');
  const example = page.getByRole('combobox', { name: '操作示例' });
  await example.selectOption('04-insert-one');
  await expect(page).toHaveURL(/\?example=04-insert-one$/);
  await expect(views.getByRole('button', { name: '表格' })).toHaveAttribute('aria-pressed', 'true');
  await views.getByRole('button', { name: 'JSON' }).click();
  await expect(page).toHaveURL(/\?example=04-insert-one&view=json$/);
  await page.reload();
  await expect(views.getByRole('button', { name: 'JSON' })).toHaveAttribute('aria-pressed', 'true');
  await example.selectOption('21-find-updated-movie');
  await expect(page.getByRole('link', { name: '按 ID 读取 →' })).toHaveAttribute('href', /\/products\/mongodb\/syntax\/queries#filter$/);
  await views.getByRole('button', { name: '执行计划' }).click();
  await expect(page).toHaveURL(/\?example=21-find-updated-movie&view=plan$/);
  await views.getByRole('button', { name: '表格' }).click();
  await expect(page).toHaveURL(/\?example=21-find-updated-movie$/);
});
