# 关联查询、横向连接与递归 CTE

跨表组合与层级遍历在不同引擎的优化器语法、物化策略、内存构建方向以及防死循环机制上差异显著。

## 1. `FULL OUTER JOIN` 支持现状

- **原生支持**：[PostgreSQL](/products/postgresql/syntax/analytics#joins)、[TimescaleDB](/products/timescaledb/syntax/analytics#joins)、[SQLite](/products/sqlite/syntax/analytics#joins)（3.39.0+）、[DuckDB](/products/duckdb/syntax/analytics#joins)、[SQL Server](/products/mssqlserver/syntax/analytics#joins)、[Oracle](/products/oracle/syntax/analytics#joins)、[ClickHouse](/products/clickhouse/syntax/analytics#joins)。
- **不支持**：[MySQL 8.4 / MariaDB](/products/mysql/syntax/analytics#joins) 仍无原生 `FULL OUTER JOIN`，需用 `LEFT JOIN` 与反连接的 `UNION ALL` 模拟；[MongoDB](/products/mongodb/syntax/analytics#lookup) 仅提供左外关联 `$lookup`；[Elasticsearch](/products/elasticsearch/syntax/analytics#joins) 不支持跨索引通用关联。

::: warning 常见逻辑陷阱
- **MySQL / 通用 SQL**：在 `LEFT JOIN` 的 `WHERE` 子句中对右表加非空过滤条件，会被优化器静默退化为 `INNER JOIN`，过滤条件应放在 `ON` 中。
- **ClickHouse JOIN 方向与零值**：必须把**小表放在 `JOIN` 右侧**（右侧表加载进内存构建哈希表）；默认 `join_use_nulls = 0`，左连接未命中行会填类型零值（`0` / `''`）而非 `NULL`；分布式表无自动 Shuffle，需注意 `GLOBAL JOIN`。
- **TimescaleDB**：关联超表（Hypertable）时务必让时间分区键参与连接或 `WHERE` 过滤以触发 Chunk 裁剪。
:::

---

## 2. 横向连接（LATERAL / APPLY）与时序 `ASOF JOIN`

当右侧子查询需要引用左侧当前行的列（例如取每个用户的最近 3 笔订单、展开每行的 JSON/数组）时，各引擎语法分为三派：

- **标准 `LATERAL`**：PostgreSQL（`LEFT JOIN LATERAL (...) ON TRUE`）、MySQL（8.0.14+）、DuckDB（`LATERAL` 关键字可省略）、ClickHouse（`JOIN LATERAL`）、Oracle（同时兼容 `LATERAL` 与 `APPLY`）。MariaDB 由优化器自动下推关联派生表；SQLite 不支持通用 `LATERAL` 子查询（仅表值函数支持横向传参）。
- **`CROSS APPLY` / `OUTER APPLY`**：SQL Server 与 Oracle（分别等价于 `INNER JOIN LATERAL` 与 `LEFT JOIN LATERAL`）。
- **高频时序 `ASOF JOIN`**：DuckDB 与 ClickHouse 原生支持 `ASOF [LEFT] JOIN`，可直接按“最近邻历史时刻”对齐两条时间流（如成交与报价），无需低效的不等式相关子查询。
- **非关系型等价方式**：MongoDB 通过 `$lookup` 内嵌 `let` + `pipeline` 子管道实现受控关联；Elasticsearch 仅支持同索引父子 `join` 字段（`has_child` / `has_parent`），且强制要求子文档以 `routing=<parent_id>` 写入同一分片，Global Ordinals 开销极高，生产优先反范式宽表。

---

## 3. CTE 物化控制与递归防环

- **`RECURSIVE` 关键字差异**：PostgreSQL、MySQL、MariaDB、SQLite、DuckDB、ClickHouse（24.4+）**必须写 `WITH RECURSIVE`**；而 **SQL Server 与 Oracle 严禁写 `RECURSIVE` 关键字**（直接写 `WITH cte AS (...)`）。
- **防死循环（Cycle Detection）**：
  - **PostgreSQL 14+ / Oracle**：原生支持 `CYCLE id SET is_cycle USING path` 子句（Oracle 亦支持专有 `CONNECT BY NOCYCLE` 与 `SYS_CONNECT_BY_PATH`）。
  - **SQL Server**：通过 `OPTION (MAXRECURSION n)` 控制最大深度（默认 `100`，超出直接抛错；设 `0` 解除上限前须确保数据无环）。
  - **MySQL / SQLite**：无原生 `CYCLE`，需手动拼接路径字符串检测环路（如 `instr(path, '/' || id || '/') = 0`）并限制 `depth`；**MySQL 递归 CTE 锚点查询中必须用 `CAST` 扩宽字符串列长度**，防止后续迭代被截断。
- **CTE 物化控制**：PostgreSQL 12+ 单次引用默认内联，多处引用默认物化（可能阻断谓词下推），可用 `MATERIALIZED` / `NOT MATERIALIZED` 显式控制；MySQL 可用 `/*+ MERGE(cte) */` / `/*+ NO_MERGE(cte) */` 提示。
- **MongoDB 层级遍历**：使用 `$graphLookup`（5.1+ 支持分片集合，超 100MB 自动溢写磁盘），但它**不保证输出顺序**，且结果数组受单文档 **16MB BSON 上限**约束。

::: code-group
```sql [PostgreSQL 14+ (原生 CYCLE 防环)]
WITH RECURSIVE org_tree (id, parent_id, name, depth) AS (
  SELECT id, parent_id, name, 1
  FROM departments
  WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id, d.parent_id, d.name, t.depth + 1
  FROM departments AS d
  INNER JOIN org_tree AS t ON d.parent_id = t.id
  WHERE t.depth < 20
) CYCLE id SET is_cycle USING traversal_path
SELECT id, name, depth
FROM org_tree
WHERE NOT is_cycle;
```

```sql [DuckDB / ClickHouse (ASOF JOIN)]
-- 按最近邻历史报价对齐每笔成交，无需不等式相关子查询
SELECT t.trade_id, t.symbol, t.trade_time, q.bid_price
FROM trades AS t
ASOF LEFT JOIN quotes AS q
  ON t.symbol = q.symbol AND t.trade_time >= q.quote_time;
```

```sql [SQL Server (OUTER APPLY 取每组最新 3 条)]
SELECT u.user_id, o.order_id, o.created_at
FROM users AS u
OUTER APPLY (
  SELECT TOP (3) order_id, created_at
  FROM orders
  WHERE orders.user_id = u.user_id
  ORDER BY created_at DESC, order_id DESC
) AS o;
```

```javascript [MongoDB (受控 $lookup 子管道)]
db.movies.aggregate([
  { $match: { year: 2015 } },
  { $limit: 5 },
  {
    $lookup: {
      from: 'comments',
      let: { movieId: '$_id' },
      pipeline: [
        { $match: { $expr: { $eq: ['$movie_id', '$$movieId'] } } },
        { $sort: { date: -1 } },
        { $limit: 3 },
        { $project: { _id: 0, name: 1, date: 1 } }
      ],
      as: 'recentComments'
    }
  }
]);
```
:::

## 各库专章

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/analytics#joins"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/analytics#joins"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/analytics#joins"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/analytics#joins"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/analytics#joins"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/analytics#joins"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/analytics#joins"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/analytics#joins"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/timescaledb/syntax/analytics#joins"><DatabaseLogo id="timescaledb" :size="20" /><span>TimescaleDB</span></a>
  <a href="/products/mongodb/syntax/analytics#lookup"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB <code>$lookup</code></span></a>
  <a href="/products/elasticsearch/syntax/analytics#joins"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>
