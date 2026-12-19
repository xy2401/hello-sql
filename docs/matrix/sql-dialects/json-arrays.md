# JSON 提取、数组展开与同元素匹配

处理半结构化文档与对象数组时有两大核心守则：**展开数组做统计时别意外丢掉空数组父行**，以及**多属性联合过滤对象数组时严防跨元素误匹配**（索引底层原理详见 [索引、搜索与 JSON](/matrix/indexes-json)）。

## 1. JSON 存储类型与路径提取

- **原生二进制 JSON**：[PostgreSQL / TimescaleDB](/products/postgresql/syntax/queries#json) 使用 `JSONB`（`col->>'k'` 提取文本）；[Oracle](/products/oracle/syntax/queries#json) 21c+ 原生二进制 `JSON` 配 `JSON_VALUE`；[SQLite](/products/sqlite/syntax/queries#json) 3.45+ 新增二进制 `JSONB`（注意**字节格式与 PostgreSQL 不兼容**）；[SQL Server 2025](/products/mssqlserver/syntax/queries#json) 新增原生二进制 `json` 类型与 `CREATE JSON INDEX`（表须有聚集主键）。
- **列式子列与嵌套类型**：[ClickHouse](/products/clickhouse/syntax/queries#json) 25.3+ 新版列式 `JSON` 类型生产就绪，可直接按 `data.a.b` 子列读取；[DuckDB](/products/duckdb/syntax/queries#json) 原生支持强类型 `STRUCT` / `LIST` 及 `col->>'$.a'`。
- **MySQL / MariaDB**：`JSON` 类型配 `col->>'$.a'`。
- **文档与搜索引擎**：[MongoDB](/products/mongodb/syntax/queries#arrays) 原生 BSON 点路径 `'a.b'`；[Elasticsearch](/products/elasticsearch/syntax/queries#json) / OpenSearch 原生 JSON 文档。

---

## 2. 展开数组同时保留空数组父行

直接 `INNER JOIN` 或默认展开会静默丢弃数组为空（`[]`）或缺失（`NULL`）的父记录，统计“订单总金额 / 评论数”时应显式使用保留空行的左连接写法：

- **PostgreSQL**：`LEFT JOIN LATERAL jsonb_array_elements(col->'items') AS elem ON TRUE`（PG17+ 亦支持 SQL 标准 `JSON_TABLE`）。
- **MySQL / MariaDB / Oracle**：`LEFT JOIN JSON_TABLE(col, '$.items[*]' COLUMNS (...)) AS jt ON TRUE`（Oracle 用 `ON 1=1`）。
- **SQLite**：`LEFT JOIN json_each(col, '$.items')`。
- **DuckDB**：`LEFT JOIN LATERAL UNNEST(arr) AS u(v) ON TRUE`。
- **SQL Server**：`OUTER APPLY OPENJSON(col, '$.items') WITH (...)`。
- **ClickHouse**：`LEFT ARRAY JOIN items`（注意：空数组父行对应的展开列会填充类型默认值 `0` / `''` 而非 `NULL`）。
- **MongoDB**：`{ $unwind: { path: '$items', preserveNullAndEmptyArrays: true } }`。

---

## 3. 对象数组“同元素”多条件匹配与索引加速

假设一条订单包含两个明细：`{ qty: 10, price: 200 }` 与 `{ qty: 1, price: 50 }`，要查找**单条明细同时满足 `qty > 5` 且 `price < 100`** 的订单：

::: code-group
```sql [PostgreSQL (jsonb_path_ops GIN)]
-- 必须用 @? 操作符（而非 jsonb_path_exists 函数）才能命中 jsonb_path_ops GIN 索引
CREATE INDEX idx_orders_data_gin ON orders USING GIN (data jsonb_path_ops);

SELECT id
FROM orders
WHERE data @? '$.items[*] ? (@.qty > 5 && @.price < 100)';
```

```sql [DuckDB / ClickHouse (高阶数组函数)]
-- DuckDB：
SELECT id FROM orders
WHERE list_any(items, x -> x.qty > 5 AND x.price < 100);

-- ClickHouse：
SELECT id FROM orders
WHERE arrayExists(x -> x.qty > 5 AND x.price < 100, items);
```

```sql [Oracle / SQL Server / SQLite]
-- Oracle：JSON_EXISTS 配合多值 JSON 索引或 JSON Search Index
SELECT id FROM orders
WHERE JSON_EXISTS(doc, '$.items[*]?(@.qty > 5 && @.price < 100)');

-- SQL Server：CROSS APPLY OPENJSON 同行过滤
SELECT DISTINCT o.id
FROM orders AS o
CROSS APPLY OPENJSON(o.doc, '$.items') WITH (qty INT '$.qty', price DECIMAL(10,2) '$.price') AS it
WHERE it.qty > 5 AND it.price < 100;

-- SQLite：EXISTS + json_each
SELECT id FROM orders AS t
WHERE EXISTS (
  SELECT 1 FROM json_each(t.doc, '$.items')
  WHERE value->>'$.qty' > 5 AND value->>'$.price' < 100
);
```

```javascript [MongoDB ($elemMatch)]
// 写成 { 'items.qty': { $gt: 5 }, 'items.price': { $lt: 100 } } 会跨元素误匹配！
// 必须使用 $elemMatch 锁定同一数组元素
db.orders.find({
  items: { $elemMatch: { qty: { $gt: 5 }, price: { $lt: 100 } } }
});
```

```json [Elasticsearch (nested)]
// 对象数组必须显式映射 "type": "nested"，否则默认会被扁平化导致跨元素误匹配
{
  "query": {
    "nested": {
      "path": "items",
      "query": {
        "bool": {
          "filter": [
            { "range": { "items.qty": { "gt": 5 } } },
            { "range": { "items.price": { "lt": 100 } } }
          ]
        }
      }
    }
  }
}
```
:::

::: warning 索引与建模红线
- **PostgreSQL**：`->>` 提取与 `jsonb_path_exists()` 函数形式**不走 GIN 索引**，必须使用 `@>`、`@?` 或 `@@` 操作符。
- **MySQL 多值索引**：`CREATE INDEX idx ON t ((CAST(tags AS CHAR(32) ARRAY)))` 配合 `MEMBER OF` / `JSON_CONTAINS` / `JSON_OVERLAPS` 加速标量数组，但**建索引为 `ALGORITHM=COPY` 锁表重建**；复杂对象数组仍需 `JSON_TABLE` 过滤。
- **MongoDB Multikey 索引**：复合索引**最多只允许包含 1 个数组字段**，且多键索引不可作为分片键前缀。
- **Elasticsearch `nested` vs `flattened`**：`nested` 默认上限 50 个字段、单文档 10,000 个嵌套对象；高动态任意键值属性应改用 `"type": "flattened"` 防止 Mapping 爆炸。
:::

## 各库专章与延伸阅读

底层索引结构详见 [索引、搜索与 JSON](/matrix/indexes-json)。

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/queries#json"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/queries#json"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/queries#json"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/queries#json"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/queries#json"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/queries#json"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/queries#json"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/queries#json"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/mongodb/syntax/queries#arrays"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB 数组查询</span></a>
  <a href="/products/elasticsearch/syntax/queries#json"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>
