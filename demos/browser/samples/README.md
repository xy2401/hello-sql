# Browser Database (IndexedDB 3.0 & OPFS) 无头 Chrome 实测示例

本目录使用 Playwright 拉起真实无头浏览器（Headless Chrome / Chromium，处于 `http://127.0.0.1` 安全上下文与 COOP/COEP 跨源隔离环境），在浏览器原生 **IndexedDB** 与 **Dedicated Web Worker OPFS (`FileSystemSyncAccessHandle`)** 中实测 8 组查询与持久化代码，采集真实返回结果、游标步进键数（`keysExamined`）、结构化克隆反序列化对象数（`recordsDeserialized`）与 `performance.now()` 毫秒耗时，并同步生成 `docs/public/sample-data/browser.json`。

## 复现步骤

在 `hello-sql` 仓库根目录执行：

```bash
node scripts/capture-browser-samples.mjs
```
