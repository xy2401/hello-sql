<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# SQLite 向量存储与检索

## 类型与版本 {#storage}

SQLite 核心可用 JSON 文本保存坐标，或把固定格式编码成 BLOB。本页用 [JSON 表值函数](https://sqlite.org/json1.html) 展开坐标，读者可以直接检查每一项乘积。要确认当前构建提供 JSON 与 `sqrt()`。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INTEGER PRIMARY KEY, v TEXT CHECK(json_array_length(v) = 2));
INSERT INTO clips VALUES (1, '[1,0]'), (2, '[0.8,0.6]');
SELECT c.id, SUM(x.value * q.value) /
       NULLIF(sqrt(SUM(x.value*x.value) * SUM(q.value*q.value)), 0) AS similarity
FROM clips c, json_each(c.v) x, json_each('[1,0]') q
WHERE x.key = q.key
GROUP BY c.id ORDER BY similarity DESC, c.id LIMIT 5;
```

## 距离与排序 {#distance}

`json_each` 的 `key` 对齐相同下标，遗漏连接条件就会把每个坐标与全部坐标相乘。分母为 0 时 `NULLIF` 返回 NULL，正式排名前应剔除无效行。

## 索引与执行计划 {#index}

普通 B-tree 能先缩小电影范围，不能直接按任意查询向量的距离查找。可选的 [sqlite-vec](https://github.com/asg017/sqlite-vec) 有独立模块与 KNN 接口。先检查加载权限和版本，不能将 JSON 扫描算作扩展实测。

## 过滤与混合检索 {#hybrid}

若已启用 FTS5，可用全文检索先生成电影键，再对这些候选精算余弦。这会排除纯语义命中。想保留两路候选时可取并集，并通过电影键统一去重。

## 电影检索与验证 {#movies}

为避免四次展开全部坐标，程序先把四条查询按下标转为四列，再一次遍历每部电影的 JSON 坐标。源码使用 SQLite 命令行的 `.import` 和 `.separator`，应交给 CLI 运行。

<VectorEvidence product="sqlite" />

### 采集源码

<<< ../../../demos/sqlite/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
