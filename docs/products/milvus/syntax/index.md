# Milvus 向量检索与标量过滤

服务端参考 Milvus 3.0.7，客户端使用 PyMilvus 3.x。代码根据[官方建集合示例](https://milvus.io/docs/create-collection.md)和[检索 API](https://milvus.io/api-reference/pymilvus/v3.0.x/MilvusClient/Vector/search.md)编写。二维向量的手算分数可与[手册实测](/products/milvus/#capture)中的 Milvus 3.0.7 结果核对。实测客户端调用 REST API。

## 在三条资料中寻找两条相似记录 {#example}

在仅供练习的本地实例中使用一个新集合。三个向量都已归一化。目标向量指向第一坐标轴，因此余弦相似度恰好等于每条记录的第一维。

```python
from pymilvus import DataType, MilvusClient

client = MilvusClient(uri="http://127.0.0.1:19530")
name = "course_vectors"
try:
    if client.has_collection(collection_name=name):
        raise RuntimeError("集合已存在，请另选空白练习库或新集合名")

    schema = MilvusClient.create_schema(auto_id=False, enable_dynamic_field=False)
    schema.add_field(field_name="id", datatype=DataType.INT64, is_primary=True)
    schema.add_field(field_name="kind", datatype=DataType.VARCHAR, max_length=16)
    schema.add_field(field_name="embedding", datatype=DataType.FLOAT_VECTOR, dim=2)
    indexes = client.prepare_index_params()
    indexes.add_index(field_name="embedding", index_type="FLAT", metric_type="COSINE")
    client.create_collection(collection_name=name, schema=schema, index_params=indexes)
    client.load_collection(collection_name=name)

    rows = [
        {"id": 1, "embedding": [1.0, 0.0], "kind": "book"},
        {"id": 2, "embedding": [0.8, 0.6], "kind": "video"},
        {"id": 3, "embedding": [0.0, 1.0], "kind": "book"},
    ]
    client.insert(collection_name=name, data=rows)
    for condition in ["", 'kind == "book"']:
        hits = client.search(
            collection_name=name, anns_field="embedding",
            data=[[1.0, 0.0]], filter=condition, limit=2,
            output_fields=["kind"], search_params={"metric_type": "COSINE"},
            consistency_level="Strong",
        )
        print([(h["id"], round(h["distance"], 3), h["entity"]["kind"])
               for h in hits[0]])
finally:
    client.close()
```

| 候选集合 | 第一名 | 第二名 |
| --- | --- | --- |
| 全部 | 1，book，1 | 2，video，0.8 |
| 仅 book | 1，book，1 | 3，book，0 |

如果先取全局前两名，再在应用里过滤，就会漏掉 3 号。这里的 `distance` 是 COSINE 分数，数值越大越相似。换成 L2 后排名方向及数值含义都要重新核对。

## 修改与核对

可在同一个连接的 `finally` 之前加入以下片段，将 2 号资料的类型改为图书。使用完整实体写入，避免把未提交的其他字段当作保留值。

```python
client.upsert(collection_name=name, data=[{**rows[1], "kind": "book"}])
print(client.get(collection_name=name, ids=[2], output_fields=["kind"],
                 consistency_level="Strong"))
```

再次运行带过滤的搜索部分，预期前两名变成 1 和 2。不要重跑创建集合的部分。本例会保留练习集合，以便后续复查。

## 如何衡量索引效果

用 [FLAT 穷举](https://milvus.io/docs/index.md) 取得一批查询的准确前 K 名。再对相同模型、相同类别条件的近似索引查询，计算每次结果与基线的交集大小除以基线条数，按类别统计平均命中率。基线为空的查询单独记录。三条数据只用于核对语义，不能说明吞吐量。

对照 [Qdrant 的同一组向量](/products/qdrant/syntax/#example) 或 [向量检索对比](/matrix/vector)。
