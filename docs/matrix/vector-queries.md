# 向量查询与混合检索

同一组向量，为什么 PostgreSQL 输出 0.04，StarRocks 输出 0.96，MongoDB 的余弦检索又可能显示 0.98？关键在于返回值和排序方向。先用可以手算的数据做校验，再看索引。

## 对齐度量与排序 {#metrics}

令查询为 `[3, 4]`，候选为 `[4, 3]`，点积 24，两个范数都是 5。下表只适用于标出的度量。其他引擎的相关性分数要按各自定义换算。

| 量 | 结果 | 更接近的方向 | 例子 |
| --- | --- | --- | --- |
| 余弦相似度 s | 0.96 | 大 | [StarRocks](../products/starrocks/vectors#distance)、[Milvus COSINE](../products/milvus/vectors#distance) |
| 余弦距离 1 − s | 0.04 | 小 | [pgvector](../products/postgresql/vectors#distance)、[Doris](../products/doris/vectors#distance) |
| 归一化分数 (1 + s) / 2 | 0.98 | 大 | [MongoDB 的 cosine 评分](../products/mongodb/vectors#distance)、本专题的电影对照 |
| L2 距离 | √2 | 小 | 先确认接口返回距离还是平方距离 |
| 内积 | 24 | 大 | [pgvector 的负内积](../products/postgresql/vectors#distance)需要反转方向 |

单位向量上，平方 L2 距离等于 `2 − 2 × s`。若输入长度差异承载业务意义，先单位化可能改变内积排名。不同模型生成的坐标即使维度一样，也要确认它们属于同一空间。

## 同一个问题的三种表达 {#queries}

问题是“在 2000 年起上映的电影中找五部最相似的作品，排除查询电影”。下面展示条件在查询中的位置。示意参数应由驱动绑定，电影有多条记录时需在去重后再取五部。

```sql
-- PostgreSQL + pgvector，按电影键取最小距离
SELECT film, MIN(embedding <=> $1::vector) AS distance
FROM movies
WHERE released >= 2000 AND film <> $2
GROUP BY film
ORDER BY distance, film
LIMIT 5;
```

```js
// MongoDB 已经为 film 和 year 声明 filter 字段
const stage = {
  $vectorSearch: {
    index: 'plots', path: 'embedding', queryVector: q,
    filter: { year: { $gte: 2000 }, film: { $ne: seed } },
    exact: true, limit: 24
  }
}
```

```python
# Qdrant 的请求体，电影键与年份在 payload 中
body = {
    "query": q, "params": {"exact": True}, "with_payload": True, "limit": 24,
    "filter": {
        "must": [{"key": "year", "range": {"gte": 2000}}],
        "must_not": [{"key": "film", "match": {"value": seed}}]
    }
}
```

SQL 例子直接按电影聚合。后两个例子先检索 24 条文档，再归并为五部电影。若重复条目占满候选集，24 条也可能不足，应扩展候选或换用全量聚合。先看[过滤顺序实验](./vector)，再核对 [MongoDB](../products/mongodb/vectors#movies) 和 [Qdrant](../products/qdrant/vectors#movies) 的完整程序。

## 索引做了什么 {#index}

| 方法 | 查询怎样缩小范围 | 调参时观察 |
| --- | --- | --- |
| FLAT 或全量扫描 | 逐条比较合格向量 | 用作正确性对照，记住过滤后剩余行数 |
| [HNSW](https://arxiv.org/abs/1603.09320) | 从稀疏上层寻找入口，在底层扩展邻居 | 建图连接数、构建开销、查询候选宽度与 Recall@K |
| [IVF](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) | 训练聚类中心，查询时只访问若干倒排列表 | 训练样本、分桶数量、探测桶数和分布漂移 |
| PQ 量化 | 将子向量编码成更短的码字，可与 IVF 等组合 | 存储节省、误差以及是否需要原向量重排 |

索引需要与维数、距离和查询写法匹配。写成复杂的表达式、聚合或改变排序方向时，应重新看执行计划。请求近似模式也不保证每个分段都访问了图索引。

## 关键词与向量怎样合并 {#fusion}

假设搜索“黑客帝国虚拟世界”。关键词通道把 A、B、C 排在前面，向量通道返回 C、A、D。两个分数的范围不同，可以用 [RRF 倒数排名融合](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)，按名次加分。这里取常数 60、名次从 1 开始，未命中的通道贡献 0。

| 电影 | 关键词名次 | 向量名次 | 融合分数 |
| --- | --- | --- | --- |
| A | 1 | 2 | 1/61 + 1/62 ≈ 0.03252 |
| C | 3 | 1 | 1/63 + 1/61 ≈ 0.03227 |
| B | 2 | 未命中 | 1/62 ≈ 0.01613 |
| D | 未命中 | 3 | 1/63 ≈ 0.01587 |

两路先应用同样的租户、可见性与时间条件。按稳定的文档或电影键去重，再合并名次。上表是手算示例，[电影实测](./vector-benchmark)验证的是向量查询和标量过滤，未把 RRF 算作实测。
