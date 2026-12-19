# 常用查询、分页、JSON 与全文检索

本页聚焦 SQL Server（2019 / 2022 / 2025 17.x）日常开发最高频的**只读查询（R）**模式，涵盖空值与排序规则、`OR` 展开游标分页、`OPENJSON` 与 2025 原生 `json` 索引、以及正则与全文检索约束。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、空值排序、排序规则与 `OR` 游标分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 位置与安全相等**：T-SQL 默认 **`ASC` 置顶、`DESC` 置底**，**不支持 `NULLS FIRST / LAST`**；升序把 `NULL` 置底须写 `ORDER BY CASE WHEN col IS NULL THEN 1 ELSE 0 END, col`。**SQL Server 2022+** 原生支持 `IS NOT DISTINCT FROM`（旧版需写 `(a = b OR (a IS NULL AND b IS NULL))` 或 `EXISTS (SELECT a INTERSECT SELECT b)`）。
- **默认大小写**：常见默认排序规则 `SQL_Latin1_General_CP1_CI_AS` 或 `Chinese_PRC_CI_AS` 为**不区分大小写、区分重音**；单次查询临时区分大小写可加 `COLLATE Chinese_PRC_CS_AS`。
- **分页与复合游标展开**：偏移分页必须伴随 `ORDER BY`，写作 `OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`。T-SQL **不支持 `(ts, id) < (@ts, @id)` 行值构造器比较**，深翻页须展开为 `OR` 分支——现代 SQL Server 优化器在配套复合索引上会将其编译为高效的多区间 `Index Seek`：

```sql
-- 复合索引：CREATE INDEX IX_Orders_Cursor ON dbo.Orders (Status, CreatedAt DESC, OrderId DESC);
SELECT OrderId, OrderNo, TotalAmount, CreatedAt
FROM dbo.Orders
WHERE Status = N'PAID'
  AND (CreatedAt < @LastCreatedAt OR (CreatedAt = @LastCreatedAt AND OrderId < @LastOrderId))
ORDER BY CreatedAt DESC, OrderId DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

---

## 2. `OPENJSON` 与 SQL Server 2025 原生 `json` 索引 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **JSON 提取与数组展开**：标量提取用 `JSON_VALUE(col, '$.a')`；保留空数组父行的展开写法为 `OUTER APPLY OPENJSON(col, '$.items') WITH (...)`；同元素多条件匹配用 `CROSS APPLY OPENJSON(...) WITH (...) WHERE ...`。
- **SQL Server 2025（17.x）重大升级**：新增原生二进制 **`json` 数据类型**、原地局部修改方法 **`col.modify('$.quota', 100)`** 以及 **`CREATE JSON INDEX idx ON dbo.T(JsonCol) FOR ('$.items')`**（要求基表具有聚集主键），直接加速 `JSON_VALUE` 与 `JSON_CONTAINS`。

```sql
-- 1. SQL Server 2025：在原生 json 列上建立 JSON 索引（基表须有聚集主键）
CREATE JSON INDEX IX_Orders_Payload_Items
ON dbo.Orders (Payload) FOR ('$.items');

-- 2. 展开数组并保留空数组父行（OUTER APPLY OPENJSON）
SELECT o.OrderId, i.Sku, i.Qty
FROM dbo.Orders AS o
OUTER APPLY OPENJSON(o.Payload, '$.items') WITH (
  Sku nvarchar(64) '$.sku',
  Qty int          '$.qty'
) AS i;
```

---

## 3. 正则与 Full-Text Search 约束 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **SQL Server 2025 原生正则**：**`REGEXP_LIKE(col, pattern)` 默认始终区分大小写**（不跟随列 `CI` 排序规则，需不区分大小写须显式传第 3 参数 `'i'`）。
- **Full-Text Search 约束**：要求基表**必须有单列、非空、唯一的 `KEY INDEX`**，每张表**最多只能建 1 个全文索引**，索引由后台进程异步填充（刚提交的事务不一定立即可搜），且 `CONTAINS` 只支持前缀通配 `'abc*'` 而不支持前导通配 `'*abc'`。

```sql
-- 1. SQL Server 2025：不区分大小写的正则匹配须显式传 'i'
SELECT ArticleId, Title
FROM dbo.Articles
WHERE REGEXP_LIKE(Title, N'sql\s+server', 'i');

-- 2. Full-Text Search 前缀检索（不支持前导通配 '*abc'）
SELECT ArticleId, Title
FROM dbo.Articles
WHERE CONTAINS((Title, Body), N'"游标*" AND "索引"');
```
