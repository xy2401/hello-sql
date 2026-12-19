# 聚合、路径遍历与分组 Top-N

Cypher 通过隐式分组键、有界可变长模式与作用域子查询（`CALL {}` / `COLLECT {}`）统一表达图聚合与多跳分析。执行计划与 `DbHits` 核验见 [执行计划与 DbHits 调优](./explain)。

## 1. 隐式分组聚合、条件计数与 `UNWIND range` 空桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)：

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

## 2. 多跳遍历上界、防笛卡尔积与最短路径 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)：

- **左外关联（`OPTIONAL MATCH`）与笛卡尔积爆炸陷阱**：连续写两个不共享变量的 `MATCH (a ...)`、`MATCH (b ...)` 或对同一中心节点同时展开多条一对多边 `MATCH (u)-[:BOUGHT]->(p), (u)-[:VIEWED]->(v)` 会产生 `M × N` 笛卡尔积！应在两段一对多聚合之间用 **`WITH u, collect(...)`** 先折叠成单行（或使用 Neo4j 5+ **`CALL (u) { ... }` / `COLLECT { ... }`** 作用域子查询，等价于 SQL 的 `LATERAL`！）。
- **可变长路径必须封顶**：**严禁在线上写无界 `-[*]->`**（遇到超级节点会在几跳内遍历全图耗尽堆内存）！必须显式限定关系类型、方向与跳数上界（如 `-[:DEPENDS_ON*1..5]->`），求最短链路使用内置双向 BFS **`shortestPath((a)-[:CALLS*..8]->(b))`**（Cypher 默认同一路径内不重复走同一条关系边，防节点重访可加 `ALL(n IN nodes(p) WHERE single(x IN nodes(p) WHERE x = n))`）：

```cypher
// 有界最短调用链（最多 8 跳，且限制节点不重复访问）
MATCH (src:Service {name: 'api-gateway'}), (dst:Service {name: 'ledger-db'})
MATCH p = shortestPath((src)-[:CALLS*1..8]->(dst))
WHERE ALL(n IN nodes(p) WHERE single(x IN nodes(p) WHERE x = n))
RETURN [n IN nodes(p) | n.name] AS hopPath, length(p) AS hops;
```

---

## 3. `CALL {}` 横向子查询分组 Top-N {#window}

Cypher 不提供 SQL `ROW_NUMBER() OVER (...)` 窗口函数，分组取前 N 条推荐使用 Neo4j 5+ 作用域子查询 **`CALL (cat) { ... }`**（等价于 SQL `LATERAL`），逐组截断 `LIMIT` 避免先全量排序再切片（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

```cypher
// 按品类逐组提取营收最高的前 2 款商品
MATCH (cat:Category)
CALL (cat) {
  MATCH (cat)<-[:IN_CATEGORY]-(p:Product)
  RETURN p
  ORDER BY p.revenueCents DESC, p.id ASC
  LIMIT 2
}
RETURN cat.name AS category, p.id AS productId, p.revenueCents AS revenueCents
ORDER BY category, revenueCents DESC;
```
