# 执行计划与 `DbHits` 调优

本页整理 Neo4j 排查慢 Cypher 查询、核验索引锚点命中与识别三大高危算子的标准方法。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与 `PROFILE` 计划见 [Neo4j 示例数据操作](../sample-data-ops)。

## 1. 预估 `EXPLAIN` 与实测 `PROFILE` {#explain}

- **`EXPLAIN`（预估计划，不执行、不改库）**：在任何 Cypher 语句前冠以 `EXPLAIN`，查看静态算子树与 `EstimatedRows`。
- **`PROFILE`（黄金实测命令）**：在 Cypher 语句前冠以 **`PROFILE`** 真实运行，返回每个算子的精确 **`Rows`**、**`DbHits`**（存储引擎底层属性/指针访问次数）与内存开销。对 `CREATE` / `MERGE` / `DELETE` 等 DML 做 `PROFILE` 实测时，可包在显式回滚事务中防止污染数据。

```cypher
// 实测查询锚点是否命中 NodeIndexSeek，并检查总 DbHits
PROFILE
MATCH (o:Order)
WHERE o.status = 'PAID' AND o.createdAt >= '2026-10-01T00:00:00Z'
RETURN o.id, o.totalCents
ORDER BY o.createdAt DESC
LIMIT 10;
```

---

## 2. 三大性能红线算子

阅读 `EXPLAIN` / `PROFILE` 算子树时，重点排查以下三类高危算子：

1. **`NodeByLabelScan` / `AllNodesScan`**：起点未命中 `NodeIndexSeek` / `NodeUniqueIndexSeek`，正在全标签或全图硬扫，应立即核查属性索引或条件写法。
2. **`CartesianProduct`**：两个无关联分支发生笛卡尔积相乘，立刻检查变量名拼写，或在两段一对多展开之间拆分 `WITH` / `CALL {}`。
3. **`Eager` 算子**：在批量导入（`UNWIND $batch`）中一旦读写同一标签冲突触发 `Eager`，引擎必须将上游全部数据物化进内存才能执行下一步，极易引发 OOM；应将节点导入与关系导入拆成两步独立查询。
