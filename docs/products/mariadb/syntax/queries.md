# 常用查询、分页、JSON 与全文检索

本页聚焦 MariaDB 10.5 ～ 11.8 LTS 日常开发最高频的**只读查询（R）**模式，重点标出与 MySQL 8.4 的关键语法分叉（ANSI `FETCH WITH TIES`、`JSON` 文本别名本质与全文插件差异）。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、空值排序与 ANSI 分页扩展 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 排序与安全相等**：与 MySQL 一致，`ASC` 默认置顶、`DESC` 默认置底，不支持 `NULLS FIRST / LAST`（用 `ORDER BY (col IS NULL), col` 模拟）；`NULL` 安全相等使用 `<=>`；10.11+ / 11.4+ 默认 `utf8mb4` 排序规则常用 `uca1400_ai_ci`（默认大小写与重音均不敏感）。
- **分页双语法支持**：除传统 `LIMIT 20 OFFSET 40` 外，MariaDB 10.6+ 原生支持 SQL 标准 **`OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`**（含 `WITH TIES` 处理并列边界值！）；深翻页仍应使用 `(created_at, id) < (?, ?)` 行值游标分页。

```sql
-- 1. MariaDB 10.6+ 支持 WITH TIES（若第 10 名有并列高分则一并返回）
SELECT player_id, score
FROM leaderboard
ORDER BY score DESC
OFFSET 0 ROWS FETCH FIRST 10 ROWS WITH TIES;

-- 2. 复合索引行值游标深分页
SELECT id, order_no, created_at
FROM orders
WHERE status = 'SHIPPED'
  AND (created_at, id) < ('2026-10-01 12:00:00', 88210)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. JSON 存储差异、虚拟列索引与 `JSON_TABLE` {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

::: warning MariaDB 与 MySQL 的 JSON 本质差异
在 MariaDB 中，`JSON` 是带 `JSON_VALID()` 检查约束的 **`LONGTEXT` 文本别名**（而非 MySQL 8 的二进制 DOM），且**不支持 MySQL 的 `col->'$.a'` / `col->>'$.a'` 箭头简写语法与 `CAST(... ARRAY)` 多值索引**！
:::

- **提取纯文本标量**：必须显式写 `JSON_UNQUOTE(JSON_EXTRACT(doc, '$.a'))` 或 `JSON_VALUE(doc, '$.a')`。
- **索引加速方式**：加速 JSON 字段查询通常建立虚拟生成列 `VIRTUAL` + 普通 B+Tree 索引。
- **保留空数组展开**：MariaDB 10.6+ 支持标准 **`JSON_TABLE`** 展开数组（配合 `LEFT JOIN JSON_TABLE(...) ON TRUE` 保留空数组父行）。

```sql
-- JSON_VALUE 虚拟生成列索引 + JSON_TABLE 数组展开
ALTER TABLE orders
  ADD COLUMN customer_tier VARCHAR(16) AS (JSON_VALUE(payload, '$.customer.tier')) VIRTUAL,
  ADD INDEX idx_orders_tier (customer_tier);

SELECT o.id, jt.sku, jt.qty
FROM orders AS o
LEFT JOIN JSON_TABLE(
  o.payload, '$.items[*]'
  COLUMNS (
    sku VARCHAR(64) PATH '$.sku',
    qty INT PATH '$.qty'
  )
) AS jt ON TRUE
WHERE o.customer_tier = 'VIP';
```

---

## 3. 模糊匹配与全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'`**：按列排序规则（如 `uca1400_ai_ci`）可命中 B+Tree 索引；任意子串 `'%abc%'` 无法利用普通索引。
- **全文检索与中文分词**：InnoDB / Mroonga 引擎支持全文检索；默认 InnoDB `FULLTEXT` 针对中文需启用 **Mroonga** 插件或应用层预分词（注意 MariaDB 默认发行版不一定内置 MySQL 同款 `ngram` 解析器，建索引前务必用 `SHOW PLUGINS` 核实）。

```sql
-- 1. 建中文全文索引前先核实已安装的分词/引擎插件
SHOW PLUGINS;

-- 2. 标准 InnoDB FULLTEXT 布尔检索（英文或已预分词文本）
SELECT id, title
FROM articles
WHERE MATCH(title, body) AGAINST('+mariadb +returning' IN BOOLEAN MODE);
```
