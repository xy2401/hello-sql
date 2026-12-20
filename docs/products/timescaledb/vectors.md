<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# TimescaleDB 向量存储与检索

## 类型与版本 {#storage}

时间分区可以缩小候选时间窗。相似度计算由所在 PostgreSQL 数据库的 [pgvector](https://github.com/pgvector/pgvector) 提供。先核对实例允许的扩展、模型版本与时间字段，不要仅凭已启用 TimescaleDB 推断具备向量索引。

## 写入与查询 {#query}

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE frames (ts timestamptz, id bigint, v vector(2), PRIMARY KEY(ts, id));
INSERT INTO frames VALUES ('2025-04-10 10:00:00+00', 1, '[1,0]');
SELECT id, ts, v <=> '[0.8,0.6]'::vector AS d
FROM frames WHERE ts >= TIMESTAMPTZ '2025-04-01 00:00:00+00'
ORDER BY d LIMIT 5;
```

## 距离与排序 {#distance}

上述普通表先说明时间过滤和距离计算，与超表转换步骤解耦。`<=>` 是余弦距离。按时间窗口做异常检测时，可以先找最近的历史片段，再比较其业务指标。

## 索引与执行计划 {#index}

除 pgvector 的索引外，有些部署可选 [pgvectorscale](https://github.com/timescale/pgvectorscale) 的 `diskann` 访问方法。检查是否支持目标表形态，分别查看 `EXPLAIN` 的分块裁剪和向量访问路径。

## 过滤与混合检索 {#hybrid}

先在明确的时间窗内做查询。若把时间新鲜度作为加权得分，应把时间衰减与语义分数分开记录。关键词通道也要使用相同时间边界与时区。

## 电影检索与验证 {#movies}

使用整数上映年份创建 hypertable，分区跨度为十年。先确认存在多个分区，再由同一实例中的 pgvector 计算 2,048 维余弦距离。年份过滤作用于候选电影。样本只包含上映年份，结果不能代表实时写入或连续时间序列的性能。

<VectorEvidence product="timescaledb" />

### 采集源码

<<< ../../../demos/timescaledb/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
