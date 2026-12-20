# TiDB 向量存储与检索

## 类型与版本 {#storage}

TiDB 使用定长 `VECTOR(n)` 表示向量，普通列继续存业务主键和年份。部署支持向量函数与部署支持向量索引需要分别检查。[向量索引](https://docs.pingcap.com/tidb/stable/vector-search-index/)还需要可用的 TiFlash 节点。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id BIGINT PRIMARY KEY, embedding VECTOR(2));
INSERT INTO clips VALUES (1, '[1,0]'), (2, '[0.8,0.6]');
SELECT id, VEC_COSINE_DISTANCE(embedding, '[1,0]') AS d
FROM clips ORDER BY d LIMIT 2;
```

## 距离与排序 {#distance}

`VEC_COSINE_DISTANCE` 是距离，按升序排列。用 `VEC_L2_DISTANCE` 时长度也参与计算，索引表达式需要同步变化。

## 索引与执行计划 {#index}

有 TiFlash 且已满足副本条件后，可用 `CREATE VECTOR INDEX by_angle ON clips ((VEC_COSINE_DISTANCE(embedding))) USING HNSW`。确认索引构建完成，并在 `EXPLAIN ANALYZE` 中核对访问路径、TiFlash 任务与扫描行数。

## 过滤与混合检索 {#hybrid}

在业务表上过滤权限和状态后，检查查询是否仍可走向量索引。若先经过业务服务取候选，再按向量重排，应记录初选覆盖率，防止把漏召回误认为距离函数的问题。

## 电影检索与验证 {#movies}

使用同一个有 TiFlash 的集群分别记录索引前后结果，先核对维度、返回数量和电影去重，再比较 Recall@5。仅完成普通 SQL 查询的记录不能证明向量索引可用。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
