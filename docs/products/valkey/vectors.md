# Valkey 向量存储与检索

## 类型与版本 {#storage}

部署时核对 [Valkey Search](https://valkey.io/topics/search/) 模块及构建支持的字段类型。示例使用 HASH 与 HNSW，`client` 是已经连接的二进制安全客户端，坐标以小端 float32 打包。

## 写入与查询 {#query}

```python
import struct

client.execute_command("FT.CREATE", "films", "ON", "HASH", "PREFIX", 1, "film:",
                       "SCHEMA", "year", "NUMERIC", "vec", "VECTOR", "HNSW", 6,
                       "TYPE", "FLOAT32", "DIM", 2, "DISTANCE_METRIC", "COSINE")
client.hset("film:2", mapping={"year": 2004, "vec": struct.pack("<2f", 0.8, 0.6)})
hits = client.execute_command(
    "FT.SEARCH", "films", "(@year:[2000 +inf])=>[KNN 5 @vec $q AS dist]",
    "PARAMS", 2, "q", struct.pack("<2f", 1, 0),
    "SORTBY", "dist", "ASC", "RETURN", 1, "dist", "DIALECT", 2)
```

## 距离与排序 {#distance}

用查询别名 `dist` 接收距离并显式升序。核验 `DIM`、类型和负载字节总数，再检查方向。文本形式的逗号分隔数列与二进制参数不同。

## 索引与执行计划 {#index}

[`FT.CREATE`](https://valkey.io/commands/ft.create/) 可声明 FLAT 或 HNSW。对同一批键比较两种索引时，保持距离与维度一致，并确认后台构建完成。分片部署还需检查各分片返回的候选数。

## 过滤与混合检索 {#hybrid}

年份用 `NUMERIC` 范围条件预筛。按照 [`FT.SEARCH`](https://valkey.io/commands/ft.search/) 支持的查询方言绑定二进制参数。标题搜索和向量搜索要分别保留权限条件，再统一文档键。

## 电影检索与验证 {#movies}

先用单条向量回读，再将 2,048 维样本按文档 ID 写入。避免直接用电影键当作 Redis 风格的唯一键，否则会覆盖同片的多份向量。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
