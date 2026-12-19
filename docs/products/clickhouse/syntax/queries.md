# 常用查询、分页、列式 JSON 与倒排检索

本页聚焦 ClickHouse 日常分析最高频的**只读查询（R）**模式，涵盖 `Nullable` 掩码代价、稀疏主键元组分页、25.3+ 列式 `JSON` 与数组高阶函数，以及 26.2+ GA 倒排 `text` 索引。写入与去重模式见 [新增、更新、去重与删除](./writes)。

## 1. 筛选、`Nullable` 掩码代价与游标分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 排序与 `Nullable(T)` 存储代价**：
  - ClickHouse 默认无论 **`ASC` 还是 `DESC` 均将 `NULL` 排在最后**（完整顺序为 `普通值 → NaN → NULL`），支持显式 `NULLS FIRST` / `NULLS LAST`。
  - 默认列类型不允许存 `NULL`（用 `0` 或空串 `''` 表示空缺）；声明 `Nullable(T)` 会为每一行额外维护一个独立的 **`UInt8` 空值掩码子列**，且 `Nullable` 列不能直接带来同等压缩率，高吞吐日志/指标表建议优先采用约定哨兵值。
- **大小写与分页**：`=` 与 `LIKE` 严格区分大小写（不区分大小写用 `ILIKE`）；支持 `LIMIT 20 OFFSET 40` 及元组比较 `(ts, id) < (?, ?)`（查询条件务必包含 `ORDER BY` 稀疏主键前缀以剪枝 Granules）。

```sql
-- 命中 MergeTree 排序键前缀 (service, ts, trace_id) 的元组游标检索
SELECT trace_id, service, duration_ms, ts
FROM span_logs
WHERE service = 'payment'
  AND (ts, trace_id) < (toDateTime64('2026-10-01 12:00:00.000', 3, 'UTC'), '009f8a12')
ORDER BY ts DESC, trace_id DESC
LIMIT 20;
```

---

## 2. 列式 `JSON` 与数组高阶匹配 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **新版列式 `JSON`（25.3+ 生产就绪）**：25.3+ 全新实现的 `JSON` 类型会将高频子路径自动拆分为独立强类型列式子列，可直接用 `payload.user.tier` 极速读取而免解析整段文本！
- **保留空数组父行的展开**：数组展开保留空数组父行使用 **`LEFT ARRAY JOIN items`**（空数组父行在展开列中填默认值 `0` / `''`）。
- **同元素多条件匹配（免展开）**：无需展开表，直接用向量化高阶函数 **`arrayExists((k, v) -> k = 'A' AND v <= 10, grades_k, grades_v)`** 或 Nested / Tuple 数组 `arrayExists(x -> x.1 = 'A' AND x.2 <= 10, grades)`。

```sql
-- 1. 25.3+ 列式 JSON 子路径直读 + 数组同元素多条件向量化过滤
SELECT
  event_id,
  payload.user.tier AS user_tier
FROM order_events
WHERE payload.user.tier = 'VIP'
  AND arrayExists(x -> x.1 = 'A' AND x.2 <= 10, grades);

-- 2. LEFT ARRAY JOIN 展开数组并保留空数组父行
SELECT event_id, item
FROM order_events
LEFT ARRAY JOIN items AS item;
```

---

## 3. 26.2+ GA 倒排 `text` 索引与词项检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **26.2+ GA 倒排 `text` 索引**：ClickHouse **26.2+ 全新倒排 `text` 索引已正式 GA**（推荐替代逐步弃用的 `ngrambf_v1` / `tokenbf_v1` 布隆跳数索引），配合 **`hasAllTokens(message, 'timeout gateway')`** 或 `hasAnyTokens` 做高精度颗粒剪枝。
- **否定条件红线**：注意 `NOT ILIKE`、`NOT hasAllTokens(...)` 等否定条件不走跳数索引，必须配合主键时间/服务前缀缩小扫描面。

```sql
-- ClickHouse 26.2+ GA 倒排 text 索引定义与词项过滤
CREATE TABLE app_logs (
  ts DateTime,
  service LowCardinality(String),
  message String,
  INDEX idx_msg_text message TYPE text(tokenizer = 'default')
) ENGINE = MergeTree ORDER BY (service, ts);

SELECT ts, message
FROM app_logs
WHERE service = 'auth' AND hasAllTokens(message, 'invalid token');
```
