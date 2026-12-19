# 常用查询、分页、JSON 与 Oracle Text 全文检索

本页聚焦 Oracle Database（19c / 21c / 23ai / 26ai）日常开发最高频的**只读查询（R）**模式，涵盖空串等价 `NULL` 红线、`IN` 列表上限演进、`OR` 展开游标分页、原生二进制 `JSON`（OSON）以及 Oracle Text 中文检索。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 空串等价 `NULL`、`IN` 列表上限与深分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

::: warning 头号迁移红线：空字符串 `''` 等同 `NULL`
在 Oracle `VARCHAR2` / `NVARCHAR2` 中，写入空串 `''` 会被直接存为 `NULL`！因此 **`WHERE col = ''` 或 `col <> ''` 结果恒为 `UNKNOWN`（0 行）**，必须统一写 `WHERE col IS NULL` / `IS NOT NULL`。
:::

- **`NULL` 排序与安全相等**：默认 **`ASC` 置底（视 `NULL` 最大）、`DESC` 置顶**，原生支持 `NULLS FIRST` / `NULLS LAST`。无原生 `IS NOT DISTINCT FROM` 关键字，空值安全相等惯用 **`DECODE(a, b, 1, 0) = 1`**（`DECODE` 内部将两个 `NULL` 视为相等！）。
- **`IN` 列表元素上限演进**：Oracle ≤21c 中单次 `col IN (v1, v2, ...)` 硬上限为 **1,000 项**（超限报 `ORA-01795`）；**Oracle 23ai / 26ai 已将该上限大幅放宽至 65,535 项**（超大集合仍建议绑定临时表或集合类型）。
- **分页写法**：12c+ 支持标准 `OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`；深分页不支持 `(ts, id) < (:ts, :id)` 不等式行比较，须展开为 `OR` 游标条件：

```sql
-- 1. 空值安全相等：两侧同为 NULL 时 DECODE 返回 1
SELECT id, email
FROM users
WHERE DECODE(referrer_code, :input_code, 1, 0) = 1;

-- 2. 复合索引深分页（命中 (status, created_at DESC, id DESC) 多范围索引扫描）
SELECT id, order_no, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at < :last_ts OR (created_at = :last_ts AND id < :last_id))
ORDER BY created_at DESC, id DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

---

## 2. 原生二进制 `JSON`（OSON）与数组检索 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **优先原生 `JSON` 类型**：21c+ 建表应优先使用原生二进制 **`JSON` 数据类型**（OSON 格式，解析与局部更新远快于旧版 `CLOB/BLOB IS JSON`）。
- **保留空数组父行展开**：使用 `LEFT OUTER JOIN JSON_TABLE(doc, '$.items[*]' COLUMNS (...)) ON 1 = 1`。
- **同元素多条件匹配**：使用 `JSON_EXISTS(doc, '$.items[*]?(@.qty > 5 && @.price < 100)')`，可建立 Multivalue Index 或 JSON Search Index 加速。

```sql
-- 1. 同元素多条件匹配（可配合 Multivalue Index / JSON Search Index 加速）
SELECT id
FROM orders
WHERE JSON_EXISTS(doc, '$.items[*]?(@.qty > 5 && @.price < 100)');

-- 2. 展开数组并保留空数组父行
SELECT o.id, jt.sku, jt.qty
FROM orders o
LEFT OUTER JOIN JSON_TABLE(
  o.doc, '$.items[*]'
  COLUMNS (
    sku VARCHAR2(64) PATH '$.sku',
    qty NUMBER       PATH '$.qty'
  )
) jt ON 1 = 1;
```

---

## 3. Oracle Text 中文全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **中文词法分析器**：建立 `INDEXTYPE IS CTXSYS.CONTEXT` 索引时，中文词法分析器首选 **`CHINESE_LEXER`**（或 `CHINESE_VGRAM_LEXER`），多语言混排选 `WORLD_LEXER`。

::: warning `CONTEXT` 索引默认不同步陷阱
默认 `CONTEXT` 索引在 DML 提交后**不会自动同步倒排表**！必须在索引参数显式声明 `PARAMETERS ('LEXER my_cn_lexer SYNC (ON COMMIT)')`，或由后台作业定时调用 `CTX_DDL.SYNC_INDEX`。
:::

```sql
-- 创建提交即同步的中文 Oracle Text 全文索引并检索
CREATE INDEX idx_articles_body_ctx ON articles (body)
INDEXTYPE IS CTXSYS.CONTEXT
PARAMETERS ('LEXER my_cn_lexer SYNC (ON COMMIT)');

SELECT id, title, SCORE(1) AS relevance
FROM articles
WHERE CONTAINS(body, '分布式 AND 事务', 1) > 0
ORDER BY SCORE(1) DESC;
```
