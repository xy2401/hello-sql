---
aside: false
---

<script setup>
import VectorDemo from './VectorDemo.vue'
</script>

# 向量检索与过滤

[向量能力与版本](./vector-support) · [向量查询与混合检索](./vector-queries) · [电影检索实测](./vector-benchmark)

同一份资料库中有两本书和一个视频。用户只要两本书。先找全库最相似的两项，再扔掉视频，会漏掉哪一本？

<VectorDemo />

## 读懂三个分数

本例用二维单位向量表示方向。对每条记录，余弦相似度等于查询与记录的点积除以两者长度的乘积。单位向量的长度都是 1。查询为 `[1, 0]` 时，三个分数正好是第一维的值 1、0.8、0。

1. 不过滤时，前两名是 1 号图书、2 号视频。
2. 将候选条件设为「只看图书」，前两名变成 1 号和 3 号。
3. 若先固定全局前两名，再删掉视频，3 号已经无法参与比较。拖动方向，看看两种操作在什么情况下又能返回相同集合。

## 同一份数据，两套接口

| 检查项 | [Milvus 示例](/products/milvus/syntax/#example) | [Qdrant 示例](/products/qdrant/syntax/#example) |
| --- | --- | --- |
| 写入对象 | 集合中的实体，字段包含主键、向量和类别 | point 包含 id、vector 和 payload |
| 向量度量 | `COSINE` | `Cosine` |
| 限定类别 | 对 `kind` 使用标量表达式 | 在 `filter.must` 内匹配 `kind` |
| 精确对照 | 用 `FLAT` 建立基准 | 在查询参数中设置 `exact: true` |
| 检查输出 | 主键、距离字段和返回属性 | point ID、score 和 payload |

上面的计算器只遍历三个向量，不会启动数据库。实际使用近似索引时，应当在**相同过滤条件**下比较精确结果和近似结果，记录召回率、尾延迟、内存和写入后可见性。结果少于 K 条时先核对满足条件的候选数。遇到同分，还要约定如何处理边界并列。

官方说明见 [Milvus 相似度量](https://milvus.io/docs/metric.md)、[Milvus 过滤检索](https://milvus.io/docs/filtered-search.md)、[Qdrant 检索](https://qdrant.tech/documentation/search/search/) 与 [Qdrant 过滤](https://qdrant.tech/documentation/search/filtering/)。另见 [向量数据库选型](/reference/selection/?use=vector)。
