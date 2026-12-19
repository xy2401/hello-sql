#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const suiteDir = path.join(root, 'demos', 'browser', 'samples');
const metaFile = path.join(suiteDir, 'meta.json');
const targetJson = path.join(root, 'docs', 'public', 'sample-data', 'browser.json');

const sha256 = textOrBuf => crypto.createHash('sha256').update(textOrBuf).digest('hex');

async function launchHeadlessBrowser() {
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function main() {
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));

  // 启动带 COOP/COEP 跨源隔离头的本地安全上下文 HTTP 服务
  const server = http.createServer((req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    });
    res.end('<!doctype html><meta charset="utf-8"><title>IndexedDB and OPFS Capture</title>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const originUrl = `http://127.0.0.1:${addr.port}/`;

  const browser = await launchHeadlessBrowser();
  const chromeVersion = browser.version();

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(originUrl);

    // 1) 在无头 Chrome 内初始化确定性 IndexedDB (shop_lab_idb) 种子数据与复合/multiEntry 索引
    const beforeCounts = await page.evaluate(async () => {
      await new Promise((resolve, reject) => {
        const del = indexedDB.deleteDatabase('shop_lab_idb');
        del.onsuccess = () => resolve();
        del.onerror = () => reject(del.error);
      });

      const db = await new Promise((resolve, reject) => {
        const openReq = indexedDB.open('shop_lab_idb', 1);
        openReq.onupgradeneeded = () => {
          const d = openReq.result;

          const customers = d.createObjectStore('customers', { keyPath: 'customer_id' });
          customers.createIndex('by_tier', 'tier', { unique: false });
          customers.createIndex('by_coupon', 'coupon_code', { unique: false });

          const orders = d.createObjectStore('orders', { keyPath: 'order_id' });
          orders.createIndex('by_status_created_id', ['status', 'created_at', 'order_id'], { unique: true });
          orders.createIndex('by_customer_status_amount', ['customer_id', 'status', 'amount'], { unique: false });
          orders.createIndex('by_tag', 'tags', { unique: false, multiEntry: true });

          const events = d.createObjectStore('api_events', { keyPath: 'event_id' });
          events.createIndex('by_ts_status_client', ['ts', 'status_code', 'client_id'], { unique: false });

          const products = d.createObjectStore('products', { keyPath: 'sku' });
          products.createIndex('by_title_lower', 'title_lower', { unique: false });

          d.createObjectStore('idempotency_keys', { keyPath: 'idempotency_key' });
        };
        openReq.onsuccess = () => resolve(openReq.result);
        openReq.onerror = () => reject(openReq.error);
      });

      const seedTx = db.transaction(
        ['customers', 'orders', 'api_events', 'products', 'idempotency_keys'],
        'readwrite'
      );

      for (const c of [
        { customer_id: 'CUST-01', name: '林知夏', tier: 'vip', coupon_code: 'SAVE20' },
        { customer_id: 'CUST-02', name: '周叙白', tier: 'vip', coupon_code: null },
        { customer_id: 'CUST-03', name: '陈予安', tier: 'standard', coupon_code: '' },
        { customer_id: 'CUST-04', name: '许清嘉', tier: 'vip' },
      ]) seedTx.objectStore('customers').put(c);

      for (const o of [
        {
          order_id: 'ORD-0001', customer_id: 'CUST-01', category: 'database', status: 'PAID',
          amount: 520, created_at: '2026-10-01T00:05:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'DB-IDB-01', category: 'database', qty: 2, unit_price: 260 }],
        },
        {
          order_id: 'ORD-0002', customer_id: 'CUST-02', category: 'database', status: 'PAID',
          amount: 680, created_at: '2026-10-01T00:12:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'DB-OPFS-02', category: 'database', qty: 2, unit_price: 340 }],
        },
        {
          order_id: 'ORD-0003', customer_id: 'CUST-03', category: 'observability', status: 'FAILED',
          amount: 150, created_at: '2026-10-01T00:18:00Z', tags: ['trial'],
          items: [{ sku: 'OBS-PERF-01', category: 'observability', qty: 1, unit_price: 150 }],
        },
        {
          order_id: 'ORD-0004', customer_id: 'CUST-04', category: 'database', status: 'PAID',
          amount: 390, created_at: '2026-10-01T00:22:00Z', tags: ['vip'],
          items: [
            { sku: 'DB-LITE-01', category: 'database', qty: 3, unit_price: 80 },
            { sku: 'SEC-CSP-01', category: 'security', qty: 1, unit_price: 150 },
          ],
        },
        {
          order_id: 'ORD-0005', customer_id: 'CUST-01', category: 'observability', status: 'PAID',
          amount: 310, created_at: '2026-10-01T00:28:00Z', tags: ['annual'],
          items: [{ sku: 'OBS-TRACE-02', category: 'observability', qty: 2, unit_price: 155 }],
        },
        {
          order_id: 'ORD-0006', customer_id: 'CUST-02', category: 'security', status: 'PAID',
          amount: 860, created_at: '2026-10-01T00:34:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'SEC-WEBAUTHN-01', category: 'security', qty: 2, unit_price: 430 }],
        },
        {
          order_id: 'ORD-0007', customer_id: 'CUST-04', category: 'database', status: 'PAID',
          amount: 750, created_at: '2026-10-01T00:41:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'DB-WASM-03', category: 'database', qty: 3, unit_price: 250 }],
        },
        {
          order_id: 'ORD-0008', customer_id: 'CUST-03', category: 'observability', status: 'PAID',
          amount: 260, created_at: '2026-10-01T00:48:00Z', tags: ['standard'],
          items: [{ sku: 'OBS-RUM-03', category: 'observability', qty: 1, unit_price: 260 }],
        },
        {
          order_id: 'ORD-0009', customer_id: 'CUST-01', category: 'database', status: 'PAID',
          amount: 760, created_at: '2026-10-01T00:50:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'DB-SYNC-04', category: 'database', qty: 2, unit_price: 380 }],
        },
        {
          order_id: 'ORD-0010', customer_id: 'CUST-02', category: 'database', status: 'PAID',
          amount: 1080, created_at: '2026-10-01T01:05:00Z', tags: ['vip', 'annual'],
          items: [{ sku: 'DB-PGLITE-09', category: 'database', qty: 2, unit_price: 540 }],
        },
      ]) seedTx.objectStore('orders').put(o);

      for (const ev of [
        { event_id: 'EV-01', ts: '2026-10-01T00:03:00Z', status_code: 200, client_id: 'tab-1' },
        { event_id: 'EV-02', ts: '2026-10-01T00:09:00Z', status_code: 502, client_id: 'tab-2' },
        { event_id: 'EV-03', ts: '2026-10-01T00:19:00Z', status_code: 200, client_id: 'tab-1' },
        { event_id: 'EV-04', ts: '2026-10-01T00:24:00Z', status_code: 200, client_id: 'tab-3' },
        { event_id: 'EV-05', ts: '2026-10-01T00:35:00Z', status_code: 504, client_id: 'tab-2' },
        { event_id: 'EV-06', ts: '2026-10-01T01:02:00Z', status_code: 200, client_id: 'tab-4' },
        { event_id: 'EV-07', ts: '2026-10-01T01:11:00Z', status_code: 200, client_id: 'tab-1' },
      ]) seedTx.objectStore('api_events').put(ev);

      for (const p of [
        { sku: 'PRD-WASM-01', title: 'Distributed Local-First Sync', title_lower: 'distributed local-first sync', category: 'database', revenue: 18500 },
        { sku: 'PRD-WASM-02', title: 'Distributed CRDT Replicator', title_lower: 'distributed crdt replicator', category: 'database', revenue: 14900 },
        { sku: 'PRD-WASM-03', title: 'OPFS SQLite VFS Driver', title_lower: 'opfs sqlite vfs driver', category: 'storage', revenue: 12300 },
        { sku: 'PRD-WASM-04', title: 'IndexedDB Cursor Profiler', title_lower: 'indexeddb cursor profiler', category: 'observability', revenue: 9600 },
      ]) seedTx.objectStore('products').put(p);

      seedTx.objectStore('idempotency_keys').put({ idempotency_key: 'IDEM-EVT-9001', order_id: 'ORD-0001', amount: 520 });

      await new Promise((res, rej) => {
        seedTx.oncomplete = () => res();
        seedTx.onerror = () => rej(seedTx.error);
      });

      window.__shopLabDb = db;
      window.__snapshotCounts = async () => {
        const names = ['customers', 'orders', 'api_events', 'products', 'idempotency_keys'];
        const tx = db.transaction(names, 'readonly');
        const counts = {};
        for (const n of names) {
          counts[n] = await new Promise((res, rej) => {
            const r = tx.objectStore(n).count();
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          });
        }
        const rootDir = await navigator.storage.getDirectory();
        let opfsEntries = 0;
        for await (const _ of rootDir.values()) opfsEntries += 1;
        counts.opfs_files = opfsEntries;
        return counts;
      };
      return await window.__snapshotCounts();
    });

    const examples = [];
    for (const item of meta.files) {
      const codeFile = path.join(suiteDir, item.input);
      const querySource = fs.readFileSync(codeFile, 'utf8');

      const captured = await page.evaluate(async ({ source, caseId }) => {
        const db = window.__shopLabDb;
        const stats = {
          transactions: [],
          indexesAccessed: [],
          cursorKind: [],
          keysExamined: 0,
          recordsDeserialized: 0,
        };

        // 代理 IDBDatabase 以透明统计事务模式、命中索引、游标步进键数与完整对象反序列化次数
        const origTx = db.transaction.bind(db);
        const instrumentedDb = new Proxy(db, {
          get(target, prop) {
            if (prop === 'transaction') {
              return (storeNames, mode = 'readonly') => {
                const stores = Array.isArray(storeNames) ? storeNames : [storeNames];
                stats.transactions.push({ stores, mode });
                const tx = origTx(storeNames, mode);
                const origStore = tx.objectStore.bind(tx);
                return new Proxy(tx, {
                  get(txTarget, txProp) {
                    if (txProp === 'objectStore') {
                      return sName => {
                        const st = origStore(sName);
                        const wrapSource = (src, label) => new Proxy(src, {
                          get(srcTarget, srcProp) {
                            if (srcProp === 'index') {
                              return idxName => {
                                const tag = `${sName}.${idxName}`;
                                if (!stats.indexesAccessed.includes(tag)) stats.indexesAccessed.push(tag);
                                return wrapSource(st.index(idxName), tag);
                              };
                            }
                            if (srcProp === 'openCursor') {
                              return (...args) => {
                                if (!stats.cursorKind.includes('openCursor')) stats.cursorKind.push('openCursor');
                                const req = srcTarget.openCursor(...args);
                                req.__helloCursorType = 'value';
                                return req;
                              };
                            }
                            if (srcProp === 'openKeyCursor') {
                              return (...args) => {
                                if (!stats.cursorKind.includes('openKeyCursor')) stats.cursorKind.push('openKeyCursor');
                                const req = srcTarget.openKeyCursor(...args);
                                req.__helloCursorType = 'key-only';
                                return req;
                              };
                            }
                            if (srcProp === 'getAll') {
                              return (...args) => {
                                if (!stats.cursorKind.includes(`${label}.getAll`)) stats.cursorKind.push(`${label}.getAll`);
                                const req = srcTarget.getAll(...args);
                                req.__helloGetAll = true;
                                return req;
                              };
                            }
                            const v = srcTarget[srcProp];
                            return typeof v === 'function' ? v.bind(srcTarget) : v;
                          },
                        });
                        return wrapSource(st, sName);
                      };
                    }
                    const v = txTarget[txProp];
                    return typeof v === 'function' ? v.bind(txTarget) : v;
                  },
                });
              };
            }
            const val = target[prop];
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });

        const helpers = {
          reqToPromise(req) {
            return new Promise((resolve, reject) => {
              req.onsuccess = () => {
                const res = req.result;
                if (req.__helloGetAll && Array.isArray(res)) {
                  stats.keysExamined += res.length;
                  stats.recordsDeserialized += res.length;
                } else if (req.__helloCursorType && res) {
                  stats.keysExamined += 1;
                  if (req.__helloCursorType === 'value') stats.recordsDeserialized += 1;
                  res.__helloReq = req;
                }
                resolve(res);
              };
              req.onerror = () => reject(req.error);
            });
          },
          continueCursor(cursor) {
            const req = cursor.__helloReq;
            return new Promise((resolve, reject) => {
              req.onsuccess = () => {
                const res = req.result;
                if (res) {
                  stats.keysExamined += 1;
                  if (req.__helloCursorType === 'value') stats.recordsDeserialized += 1;
                  res.__helloReq = req;
                }
                resolve(res);
              };
              req.onerror = () => reject(req.error);
              cursor.continue();
            });
          },
        };

        const fn = new Function('return (' + source.replace(/^(?:\s*\/\/[^\n]*\n)+/, '').trim() + ')')();
        const t0 = performance.now();
        const rows = await fn(instrumentedDb, helpers);
        const elapsedMs = Number(Math.max(0.01, performance.now() - t0).toFixed(3));

        return {
          caseId,
          rows,
          elapsedMs,
          secureContext: window.isSecureContext,
          crossOriginIsolated: window.crossOriginIsolated,
          userAgent: navigator.userAgent,
          stats,
        };
      }, { source: querySource, caseId: item.id });

      const isOpfs = item.id === '08-opfs-worker-sync-access-handle';
      const plan = isOpfs
        ? {
          runtime: `Headless Chrome ${chromeVersion} (Dedicated Web Worker OPFS)`,
          secureContext: captured.secureContext,
          crossOriginIsolated: captured.crossOriginIsolated,
          mechanism: 'FileSystemDirectoryHandle -> FileSystemFileHandle -> createSyncAccessHandle()',
          synchronousOps: ['truncate(0)', 'write(Uint8Array)', 'flush()', 'getSize()', 'read(Uint8Array)', 'close()', 'removeEntry()'],
          workerIoMs: captured.rows[0]?.worker_sync_io_ms ?? captured.elapsedMs,
          writtenBytes: captured.rows[0]?.written_bytes ?? 0,
        }
        : {
          runtime: `Headless Chrome ${chromeVersion} (Chromium IndexedDB)`,
          secureContext: captured.secureContext,
          crossOriginIsolated: captured.crossOriginIsolated,
          transactions: captured.stats.transactions,
          indexesAccessed: captured.stats.indexesAccessed,
          accessMethods: captured.stats.cursorKind.length > 0 ? captured.stats.cursorKind : ['IDBObjectStore.add / count'],
          keysExamined: captured.stats.keysExamined,
          recordsDeserialized: captured.stats.recordsDeserialized,
          rowsReturned: captured.rows.length,
          elapsedMs: captured.elapsedMs,
        };

      const summaryText = isOpfs
        ? `Dedicated Worker OPFS 同步句柄 · 读写 ${captured.rows[0]?.written_bytes ?? 0} B`
        : `${captured.stats.indexesAccessed.join(', ') || 'Primary Store'} · 扫键 ${captured.stats.keysExamined} / 反序列化 ${captured.stats.recordsDeserialized}`;

      const metrics = isOpfs
        ? [
          { label: '同步写入字节', value: Number(captured.rows[0]?.written_bytes ?? 0), unit: 'B' },
          { label: 'Worker I/O 耗时', value: Number(captured.rows[0]?.worker_sync_io_ms ?? captured.elapsedMs), unit: 'ms' },
          { label: '安全隔离上下文', value: captured.crossOriginIsolated ? 'COOP+COEP' : 'Secure' },
        ]
        : [
          { label: '返回记录数', value: captured.rows.length, unit: 'rows' },
          { label: '扫描索引键', value: captured.stats.keysExamined, unit: 'keys' },
          { label: '反序列化文档', value: captured.stats.recordsDeserialized, unit: 'docs' },
        ];

      const serializedResult = `${JSON.stringify(captured.rows, null, 2)}\n`;
      examples.push({
        id: item.id,
        title: item.title,
        category: item.category,
        notes: item.notes,
        query: querySource,
        status: 'passed',
        operation: item.operation,
        namespace: item.namespace,
        inputSha256: sha256(querySource),
        result: captured.rows,
        outputSha256: sha256(serializedResult),
        execution: {
          durationMs: captured.elapsedMs,
          summary: summaryText,
          metrics,
          plan,
        },
      });
    }

    const afterCounts = await page.evaluate(async () => await window.__snapshotCounts());
    if (JSON.stringify(beforeCounts) !== JSON.stringify(afterCounts)) {
      throw new Error(`Browser seed state mutated! before=${JSON.stringify(beforeCounts)} after=${JSON.stringify(afterCounts)}`);
    }

    const engineLabel = `Headless Chrome ${chromeVersion} · IndexedDB & Worker OPFS`;
    const dataset = {
      schemaVersion: 1,
      id: meta.id,
      title: meta.title,
      description: meta.description,
      language: 'javascript',
      defaultExampleId: meta.defaultExampleId,
      source: {
        label: 'Hello SQL · demos/browser/samples',
        url: meta.engineUrl,
        recordedAt: new Date().toISOString(),
        engine: engineLabel,
      },
      counts: {
        passed: examples.length,
        failed: 0,
        skipped: 0,
        'not-run': 0,
      },
      examples,
    };

    fs.mkdirSync(path.dirname(targetJson), { recursive: true });
    fs.writeFileSync(targetJson, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify({
      id: dataset.id,
      engine: engineLabel,
      examples: examples.length,
      sampleCountsUnchanged: true,
      output: path.relative(root, targetJson),
    }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
