# Neo4j (Cypher) 常用查询与调优语法

Neo4j 是基于免索引邻接（Index-Free Adjacency）存储架构的原生属性图数据库，采用声明式图模式匹配语言 **Cypher**（以及 ISO GQL 标准演进语法）。本页汇总 Neo4j 2025.08 在三值空值语义、锚点索引与游标分页、隐式分组聚合、多跳路径防膨胀与 `COLLECT {}` 横向子查询、`MERGE` 原子图幂等写入以及 `PROFILE`（`DbHits`）调优中的核心工程准则（容器实测结果与 `PROFILE` 计划见 [示例数据操作](../sample-data-ops)）。

## 1. 空值/属性缺失同义、Range/Text 索引与游标深分页 {#pagination}

- **`null` 即“属性不存在”**：在 Neo4j 属性图中，**节点/关系上不存在某属性与该属性为 `null` 完全等价**（`SET n.coupon = null` 会直接物理移除该属性！）。比较遵循三值逻辑（`n.coupon = null` 恒为 `null`，必须写 `n.coupon IS NULL` / `IS NOT NULL`）；空值排序在 `ASC` 时默认排在最后（`DESC` 时排在最前），字符串默认严格区分大小写。
- **索引锚点（Anchor Lookup）与游标翻页**：图遍历只是“跳边快”，**找到起点节点依然必须靠索引**（`CREATE RANGE INDEX idx_order_status_ts FOR (o:Order) ON (o.status, o.createdAt, o.id)`）！深分页用复合排序键区间过滤替代大 `SKIP`：

```cypher
// 命中复合 Range 索引定位起点并执行确定性游标分页
MATCH (o:Order)
WHERE o.status = 'PAID'
  AND o.couponCode IS NULL
  AND (o.createdAt < '2026-10-01T01:30:00Z'
       OR (o.createdAt = '2026-10-01T01:30:00Z' AND o.id < 'ORD-018'))
RETURN o.id AS orderId, o.totalCents AS totalCents, o.createdAt AS createdAt
ORDER BY o.createdAt DESC, o.id DESC
LIMIT 6;
```

---

## 2. 隐式分组聚合、条件计数与 `UNWIND range` 空桶补零 {#aggregation}

- **Cypher 的隐式 `GROUP BY` 机制（头号易错点！）**：Cypher 没有 `GROUP BY` 关键字——在 `RETURN` 或 `WITH` 子句中，**凡是与聚合函数（`count`、`sum`、`avg`、`collect`）同处一层的非聚合表达式，都会自动成为分组键**！一旦误把高基数节点变量 `n` 带进 `RETURN n, count(r)`，就会退化成按每个节点分组。
- **条件聚合与时间空桶补零**：条件计数用 `sum(CASE WHEN o.status = 'FAILED' THEN 1 ELSE 0 END)` 或 `COUNT { (c)-[:PLACED]->(o:Order) WHERE o.status = 'FAILED' }`（后者甚至无需展开所有关系即可走元数据计数）；空桶补零用 `UNWIND range(0, 7)` 构造连续刻度轴后配合 `OPTIONAL MATCH`：

```cypher
UNWIND range(0, 7) AS slot
WITH slot,
     datetime('2026-10-01T00:00:00Z') + duration({minutes: slot * 15}) AS bucketStart,
     datetime('2026-10-01T00:00:00Z') + duration({minutes: (slot + 1) * 15}) AS bucketEnd
OPTIONAL MATCH (e:ApiEvent)
WHERE e.ts >= toString(bucketStart) AND e.ts < toString(bucketEnd)
RETURN toString(bucketStart) AS bucketUtc,
       count(e) AS totalEvents,
       sum(CASE WHEN e IS NOT NULL AND e.httpStatus >= 500 THEN 1 ELSE 0 END) AS error5xx
ORDER BY bucketUtc;
```

---

## 3. 多跳遍历上界、`CALL {}` 横向 Top-N 与最短路径 {#joins-window}

- **左外关联（`OPTIONAL MATCH`）与笛卡尔积爆炸陷阱**：连续写两个不共享变量的 `MATCH (a ...)`、`MATCH (b ...)` 或对同一中心节点同时展开多条一对多边 `MATCH (u)-[:BOUGHT]->(p), (u)-[:VIEWED]->(v)` 会产生 `M × N` 笛卡尔积！应在两段一对多聚合之间用 **`WITH u, collect(...)`** 先折叠成单行（或使用 Neo4j 5+ **`CALL (u) { ... }` / `COLLECT { ... }`** 作用域子查询，等价于 SQL 的 `LATERAL`！）。
- **可变长路径必须封顶**：**严禁在线上写无界 `-[*]->`**（遇到超级节点会在几跳内遍历全图耗尽堆内存）！必须显式限定关系类型、方向与跳数上界（如 `-[:DEPENDS_ON*1..5]->`），求最短链路使用内置双向 BFS **`shortestPath((a)-[:CALLS*..8]->(b))`**（Cypher 默认同一路径内不重复走同一条关系边，防节点重访可加 `ALL(n IN nodes(p) WHERE single(x IN nodes(p) WHERE x = n))`）。
- **分组 Top-N**：使用 `CALL (cat) { MATCH (cat)<-[:IN_CATEGORY]-(p:Product) RETURN p ORDER BY p.revenueCents DESC LIMIT 2 }` 避免先全量排序再切片。

---

## 4. `MERGE` 原子幂等图写入铁律与索引分类 {#json-upsert-fts}

- **`MERGE` 切忌整条复杂模式一把梭（头号数据重复事故根源！）**：
  - `MERGE` 是“全有或全无”匹配：若直接写 `MERGE (u:User {id: 'u1'})-[:FOLLOWS]->(v:User {id: 'u2'})`，当 `u1` 与 `u2` 节点其实已存在但两人之间尚无 `FOLLOWS` 边时，**`MERGE` 会判定整条模式不存在，从而额外新建两个重复的 `User` 节点**！
  - **黄金守则**：**永远先分别 `MERGE`（或 `MATCH`）两端节点，再单独 `MERGE` 中间的关系边**，并预先建立唯一性约束 `CREATE CONSTRAINT user_id_uniq FOR (u:User) REQUIRE u.id IS UNIQUE`，配合 `ON CREATE SET` / `ON MATCH SET` 区分首次创建与更新：

```cypher
MERGE (u:Account {id: 'ACC-01'})
MERGE (m:Merchant {id: 'MCH-09'})
MERGE (u)-[r:TRANSFERRED_TO {txRef: 'TX-2026-901'}]->(m)
ON CREATE SET r.amountCents = 25000, r.retryCount = 0, r.updatedAt = '2026-10-01T10:30:00Z'
ON MATCH  SET r.retryCount = r.retryCount + 1, r.updatedAt = '2026-10-01T10:30:00Z'
RETURN u.id AS fromAccount, m.id AS toMerchant, r.txRef AS txRef, r.retryCount AS retryCount;
```

- **Neo4j 5 / 2025 专用索引分工**：`RANGE` 索引负责精确等值、数值/时间区间与前缀 `STARTS WITH`；**`TEXT` 索引**加速字符串子串 `CONTAINS` 与后缀 `ENDS WITH`；分词全文与模糊评分使用基于 Lucene 的 **`FULLTEXT` 索引**（`CALL db.index.fulltext.queryNodes(...)`）。

---

## 5. 执行计划黄金命令：`EXPLAIN` 与 `PROFILE`（紧盯 `DbHits`） {#explain}

- **预估 vs 实测命令**：在任何 Cypher 语句前冠以 `EXPLAIN` 查看静态算子树与 `EstimatedRows`（不执行、不改库）；冠以 **`PROFILE`** 真实运行并返回每个算子的精确 **`Rows`**、**`DbHits`**（存储引擎底层属性/指针访问次数）与内存开销（DML 实测可包在显式回滚事务中）。
- **三大性能红线算子**：
  1. **`NodeByLabelScan` / `AllNodesScan`**：起点未命中 `NodeIndexSeek` / `NodeUniqueIndexSeek`，正在全标签或全图硬扫。
  2. **`CartesianProduct`**：两个无关联分支相乘，立刻检查变量名拼写或拆分 `WITH` / `CALL {}`。
  3. **`Eager` 算子**：在批量导入（`UNWIND $batch`）中一旦读写标签冲突触发 `Eager`，引擎必须将上游全部数据物化进内存才能执行下一步，极易引发 OOM，应将节点导入与关系导入拆成两步独立查询。
