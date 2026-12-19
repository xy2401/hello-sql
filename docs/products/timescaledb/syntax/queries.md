# 常用查询、Chunk 裁剪、JSONB 与全文检索

本页聚焦 TimescaleDB 超表（Hypertable）最高频的**只读查询（R）**模式，涵盖左闭右开时间窗 Chunk 分区裁剪、行值游标分页以及继承自 PostgreSQL 的 JSONB 与模糊/全文检索。写入、压缩分块更新与幂等去重见 [新增、更新、Upsert 与删除](./writes)。

## 1. 左闭右开时间窗裁剪与游标分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **继承 PG 空值与类型规则**：`NULL` 默认 `ASC` 置底 / `DESC` 置顶，支持 `IS NOT DISTINCT FROM` 与行值游标 `(ts, device_id) < (:ts::timestamptz, :id::bigint)`。
- **Chunk 分区裁剪铁律**：超表按时间列自动切分为众多物理子表（Chunks）。所有查询必须在 `WHERE` 子句直接对分区时间列施加**无函数包裹的左闭右开范围 `ts >= :start AND ts < :end`**（若写成 `date(ts) = '2026-10-01'` 会阻断编译期/运行期 Chunk Exclusion，导致扫描全部历史分块！）。

```sql
-- 触发超表 Chunk 裁剪 + 复合索引游标分页（索引：(device_id, ts DESC)）
SELECT ts, device_id, cpu_pct, mem_bytes
FROM host_metrics
WHERE device_id = 1024
  AND ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-02 00:00:00Z'
  AND ts <  :cursor_ts::timestamptz
ORDER BY ts DESC
LIMIT 50;
```

---

## 2. JSONB 元数据与数组检索 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **完整继承 PostgreSQL JSONB**：超表中的扩展标签列（如 `tags JSONB`）完整支持 `@>`、`@?` 配合 `GIN (tags jsonb_path_ops)` 索引以及 `LEFT JOIN LATERAL jsonb_array_elements(...) ON TRUE` 展开（详见 [PostgreSQL JSONB 检索](/products/postgresql/syntax/queries#json)）。
- **与时间裁剪联合过滤**：在超表上按 JSONB 标签筛选时，务必同时带上分区时间列范围 `ts >= ... AND ts < ...`，先剪除无关历史 Chunk，再在剩余活跃分块的 GIN 索引上检索。

```sql
-- 先按时间窗剪除历史 Chunk，再在活跃分块上命中 JSONB GIN 索引
CREATE INDEX idx_metrics_tags_gin ON host_metrics USING GIN (tags jsonb_path_ops);

SELECT ts, device_id, cpu_pct
FROM host_metrics
WHERE ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-02 00:00:00Z'
  AND tags @> '{"env": "prod", "region": "ap-east"}';
```

---

## 3. 模糊匹配与全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **继承 PostgreSQL 文本检索栈**：完整支持 `text_pattern_ops` 前缀索引、`pg_trgm` 三元组子串/正则 GIN 索引，以及 `tsvector` + `tsquery` 自然语言全文检索（详见 [PostgreSQL 模糊匹配与全文检索](/products/postgresql/syntax/queries#text)）。
- **时序日志表建索引提醒**：为高频写入日志超表建 `pg_trgm` / `tsvector` 索引时，建议控制保留周期或搭配压缩策略，避免冷 Chunk 的倒排索引长期占用过多磁盘与内存缓冲。

```sql
-- 配合时间范围裁剪使用 pg_trgm 检索异常日志
SELECT ts, device_id, message
FROM device_logs
WHERE ts >= now() - INTERVAL '6 hours'
  AND message ILIKE '%timeout%';
```
