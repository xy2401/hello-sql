# Oracle Database 向量存储与检索

## 类型与版本 {#storage}

支持 AI Vector Search 的 Oracle Database 提供 `VECTOR(维数, 元素格式)`，例如 `VECTOR(2, FLOAT32)`。写入前检查目标版本、兼容级别和模型对应的维数。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id NUMBER PRIMARY KEY, v VECTOR(2, FLOAT32));
INSERT INTO clips VALUES (1, TO_VECTOR('[1,0]', 2, FLOAT32));
INSERT INTO clips VALUES (2, TO_VECTOR('[0.8,0.6]', 2, FLOAT32));
SELECT id, VECTOR_DISTANCE(v, TO_VECTOR('[1,0]', 2, FLOAT32), COSINE) AS d
FROM clips ORDER BY d FETCH FIRST 2 ROWS ONLY;
```

## 距离与排序 {#distance}

[`VECTOR_DISTANCE`](https://docs.oracle.com/en/database/oracle/oracle-database/26/vecse/vector_distance.html) 可指定 `COSINE`、`EUCLIDEAN` 等度量。示例显式写出余弦距离，按升序取最近两项，避免依赖隐含的默认度量。

## 索引与执行计划 {#index}

[CREATE VECTOR INDEX](https://docs.oracle.com/en/database/oracle/oracle-database/26/sqlrf/create-vector-index.html) 包含基于图的 HNSW 与基于邻居分区的 IVF 路径。保存普通精确查询作对照，再按版本使用 `FETCH APPROX`，核对索引距离、目标精度与实际计划。

## 过滤与混合检索 {#hybrid}

需要结合 Oracle Text 检索时，先对词法和语义两路施加同样的年份与权限约束。将主键和各自排名合并后再关联展示字段，避免长文本参与每次向量比较。

## 电影检索与验证 {#movies}

若导入这批电影，先按 2,048 维 FLOAT32 建列，抽查首行往返与自距离。以独立全量结果评估近似查询，记录索引类型与准确度设置。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)
