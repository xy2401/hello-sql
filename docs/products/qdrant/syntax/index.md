# Qdrant 的点、载荷和向量查询

以下 REST 示例基于[官方快速入门](https://qdrant.tech/documentation/quickstart/)和 [Query Points](https://api.qdrant.tech/api-reference/search/query-points)，适用于支持统一查询端点的 Qdrant。预期值由输入向量推导，[手册实测](/products/qdrant/#capture)记录了服务端的返回顺序、得分和更新后的计数。

## 先过滤图书，再取相似度前两名 {#example}

以下命令在已配置的本地练习服务中运行。请使用同一个 Bash 会话和全新的测试集合名。创建失败即停止，避免对现有同名集合写入。

```bash
set -e
BASE=http://127.0.0.1:6333
SET="$BASE/collections/course_vectors"
curl -fsS -X PUT "$SET" \
  -H 'Content-Type: application/json' \
  -d '{"vectors":{"size":2,"distance":"Cosine"}}'

curl -fsS -X PUT "$SET/index?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"field_name":"kind","field_schema":"keyword"}'

curl -fsS -X PUT "$SET/points?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"points":[
    {"id":1,"vector":[1,0],"payload":{"kind":"book"}},
    {"id":2,"vector":[0.8,0.6],"payload":{"kind":"video"}},
    {"id":3,"vector":[0,1],"payload":{"kind":"book"}}
  ]}'
```

`wait=true` 让写入请求等待操作应用。相同 ID 的点再次 Upsert 会替换原点，重放时需要保留完整向量和载荷。这里为 `kind` 建立 keyword 索引，以便执行离散类别的精确匹配。

```bash
curl -fsS -X POST "$SET/points/query" \
  -H 'Content-Type: application/json' \
  -d '{"query":[1,0],"limit":2,"with_payload":true,
       "params":{"exact":true}}'

curl -fsS -X POST "$SET/points/query" \
  -H 'Content-Type: application/json' \
  -d '{"query":[1,0],"limit":2,"with_payload":true,
       "params":{"exact":true},
       "filter":{"must":[{"key":"kind","match":{"value":"book"}}]}}'
```

比较两次响应中 `result.points` 的主键、类别和分数。由于三个候选都是单位向量，查询向量 `[1,0]` 与各候选的余弦相似度等于其第一维。允许浮点表示的微小差别。

| 范围 | 预期 ID 和分数 | 原因 |
| --- | --- | --- |
| 全体 | 1 号约 1，2 号约 0.8 | 2 号视频比 3 号图书更相似 |
| 图书 | 1 号约 1，3 号约 0 | 2 号不满足过滤条件，3 号仍是有效候选 |

## 只修改一个属性

将 2 号点重新分类，保留向量。这里使用载荷更新接口，避免把其他字段丢掉。

```bash
curl -fsS -X POST "$SET/points/payload?wait=true" \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"kind":"book"},"points":[2]}'
```

再发出带过滤的请求，预期 ID 为 1 和 2。用同一个过滤条件做精确计数，核对图书数量是否从 2 变为 3。样例保留集合方便继续查询。

```bash
curl -fsS -X POST "$SET/points/count" \
  -H 'Content-Type: application/json' \
  -d '{"exact":true,"filter":{"must":[{"key":"kind","match":{"value":"book"}}]}}'
```

## 调优时控制变量

参考 [Qdrant 索引说明](https://qdrant.tech/documentation/manage-data/indexing/)。精确查询适合建立真值集。测试近似检索时，在足够大的已建索引集合中关闭 `exact`，逐步调整 `hnsw_ef`，比较同一组查询的召回率与延迟分布。少量样本可能直接走扫描路径。

对照 [Milvus 同题](/products/milvus/syntax/#example) 和 [向量检索对比](/matrix/vector)。
