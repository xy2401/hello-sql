# Redis 向量存储与检索

## 类型与版本 {#storage}

Redis 的[向量检索](https://redis.io/docs/latest/develop/ai/search-and-query/vectors/)依赖查询引擎。先确认提供 `FT.CREATE` 与 `FT.SEARCH`。HASH 通常用二进制字段，JSON 可用数值数组。以下 Python 片段假设已连接支持这些命令的客户端 `r`，服务按小端 float32 解读向量。

## 写入与查询 {#query}

```python
import struct

r.execute_command("FT.CREATE", "clips", "ON", "HASH", "PREFIX", 1, "clip:",
                  "SCHEMA", "kind", "TAG", "v", "VECTOR", "FLAT", 6,
                  "TYPE", "FLOAT32", "DIM", 2, "DISTANCE_METRIC", "COSINE")
r.hset("clip:2", mapping={"kind": "book", "v": struct.pack("<2f", 0.8, 0.6)})
result = r.execute_command(
    "FT.SEARCH", "clips", "(@kind:{book})=>[KNN 5 @v $q AS d]",
    "PARAMS", 2, "q", struct.pack("<2f", 1, 0),
    "SORTBY", "d", "ASC", "RETURN", 1, "d", "DIALECT", 2)
```

## 距离与排序 {#distance}

`COSINE` 下的 `d` 是距离，越小越近。`PARAMS 2` 指一对名称与参数值，`FLAT 6` 则表示随后的六个配置参数。不要把 JSON 字符串直接传给 HASH 的二进制向量字段。

## 索引与执行计划 {#index}

先以 FLAT 全量扫描建立对照。换成 HNSW 后分别观察建图参数、查询时的 `EF_RUNTIME`、索引内存和召回率。可用 `FT.INFO clips` 检查索引行数与失败情况。

## 过滤与混合检索 {#hybrid}

`@kind:{book}` 与 KNN 放在同一查询内。若还要考虑标题关键词，可以另取全文排名，按键去重后融合。需要返回超过默认页大小的候选时也要显式设置 `LIMIT`。

## 电影检索与验证 {#movies}

2,048 维 FLOAT32 的单条向量值是 8,192 字节，写入前要去掉统一文件的 8 字节行头。将电影键和年份另存为可过滤字段。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
