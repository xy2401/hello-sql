# 新增、更新、`MERGE` 与删除

本页整理 Neo4j Cypher 变更类操作（C / U / D）的高频写法，重点涵盖批量创建、局部属性合并、`MERGE` 原子幂等写入防重铁律以及安全分批删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. 新增节点、关系与 `UNWIND` 批量写入 {#insert}

- **单条创建**：`CREATE` 无条件新建节点或关系（不做存在性检查）。
- **批量导入**：参数化传入对象数组，通过 **`UNWIND $batch AS row`** 批量写入；大批量数据务必用 `CALL (row) { ... } IN TRANSACTIONS OF 1000 ROWS` 分批提交以控制事务堆内存。

```cypher
// 使用 UNWIND 参数化批量创建订单节点
UNWIND $orders AS row
CREATE (o:Order {
  id: row.id,
  status: row.status,
  totalCents: row.totalCents,
  createdAt: row.createdAt
})
RETURN count(o) AS insertedCount;
```

---

## 2. 局部更新与属性移除 {#update}

- **局部修改**：使用 `SET n.prop = value` 修改单个属性，或用 **`SET n += $props`** 仅合并更新 Map 中出现的字段（**切忌误写 `SET n = $props`**，等号赋值会清空节点上未包含在 `$props` 中的全部已有属性！）。
- **移除属性**：`REMOVE n.couponCode` 与 `SET n.couponCode = null` 效果完全等价，均会从存储层物理移除该属性。

```cypher
MATCH (o:Order {id: 'ORD-018'})
SET o += { status: 'SHIPPED', updatedAt: '2026-10-01T12:00:00Z' }
REMOVE o.tempFlag
RETURN o.id, o.status, o.updatedAt;
```

---

## 3. `MERGE` 原子幂等图写入铁律 {#upsert}

- **`MERGE` 切忌整条复杂模式一把梭（头号数据重复事故根源！）**：
  - `MERGE` 是“全有或全无”匹配：若直接写 `MERGE (u:User {id: 'u1'})-[:FOLLOWS]->(v:User {id: 'u2'})`，当 `u1` 与 `u2` 节点其实已存在但两人之间尚无 `FOLLOWS` 边时，**`MERGE` 会判定整条模式不存在，从而额外新建两个重复的 `User` 节点**！
- **黄金守则**：
  1. **永远先分别 `MERGE`（或 `MATCH`）两端节点，再单独 `MERGE` 中间的关系边**；
  2. 预先在节点标识键上建立唯一性约束 `CREATE CONSTRAINT user_id_uniq FOR (u:User) REQUIRE u.id IS UNIQUE`（同时保证并发安全与索引寻址）；
  3. 配合 **`ON CREATE SET`** / **`ON MATCH SET`** 区分首次创建与命中更新。

```cypher
MERGE (u:Account {id: 'ACC-01'})
MERGE (m:Merchant {id: 'MCH-09'})
MERGE (u)-[r:TRANSFERRED_TO {txRef: 'TX-2026-901'}]->(m)
ON CREATE SET r.amountCents = 25000, r.retryCount = 0, r.updatedAt = '2026-10-01T10:30:00Z'
ON MATCH  SET r.retryCount = r.retryCount + 1, r.updatedAt = '2026-10-01T10:30:00Z'
RETURN u.id AS fromAccount, m.id AS toMerchant, r.txRef AS txRef, r.retryCount AS retryCount;
```

---

## 4. 安全删除与 `DETACH DELETE` 分批清理 {#delete}

- **删除关系 vs 删除节点**：`DELETE r` 可直接删除关系；`DELETE n` 仅允许删除没有任何关联边的孤立节点（否则报错）。
- **级联拆边删除**：需要连同节点及其全部入边/出边一并删除时，使用 **`DETACH DELETE n`**。
- **大规模清理分批提交**：清理数万以上历史节点时，严禁单事务全量 `MATCH (e:ApiEvent) DETACH DELETE e`，必须用 `IN TRANSACTIONS` 分批落盘：

```cypher
// 分批清理过期事件节点（每 1000 条独立提交一次事务，防止堆内存溢出）
MATCH (e:ApiEvent)
WHERE e.ts < '2026-09-01T00:00:00Z'
CALL (e) {
  DETACH DELETE e
} IN TRANSACTIONS OF 1000 ROWS;
```
