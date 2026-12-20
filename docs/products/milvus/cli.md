# Milvus 连接与执行

资料核对日期：2026-12-19。

本页使用 PyMilvus 的 `MilvusClient` 连接已准备好的 Milvus 服务。代码按[官方快速入门](https://milvus.io/docs/quickstart.md)与 API 文档编写。[手册实测](/products/milvus/#capture)使用 Python 标准库向 Milvus 3.0.7 发出 REST 请求，下面的 SDK 初始化步骤独立展示。下面从只读的集合清单开始，再检查检索需要的字段和索引。

## 核对解释器与目标

在安装了客户端的终端中确认 Python 路径，避免命令行和编辑器加载不同包。

```bash
python --version
python -m pip show pymilvus
python -c "import sys; print(sys.executable)"
```

示例默认访问本机 19530 的 `default` 数据库。目标不是本地开发实例时，通过受控的配置注入 `MILVUS_URI`、`MILVUS_DB` 与所需的 `MILVUS_TOKEN`，并核对 TLS 及证书。不要将令牌写进代码仓库或打印到诊断日志。

```python
import os
from pymilvus import MilvusClient

options = {
    "uri": os.getenv("MILVUS_URI", "http://127.0.0.1:19530"),
    "db_name": os.getenv("MILVUS_DB", "default"),
    "timeout": 10,
}
if os.getenv("MILVUS_TOKEN"):
    options["token"] = os.environ["MILVUS_TOKEN"]

client = MilvusClient(**options)
try:
    names = client.list_collections()
    print("collections", names)
    if "course_vectors" in names:
        print(client.describe_collection(collection_name="course_vectors"))
        print(client.list_indexes(collection_name="course_vectors"))
finally:
    client.close()
```

集合清单只反映所选数据库和当前身份可见的对象。若需要对照本章示例，应该能在 `course_vectors` 的定义中找到整型主键 `id`、标量字段 `kind` 和二维向量字段 `embedding`。已有同名集合的结构如果不同，请使用独立练习库，勿改写现有数据。

## 读取和检索怎样选

| 业务问题 | 入口 | 核对内容 |
| --- | --- | --- |
| 2 号资料是否已写入 | `get` | 主键和原始类别 |
| 只列出图书 | `query` | 标量过滤表达式、输出字段和条数限制 |
| 找最像指定向量的两本书 | `search` | 向量字段、度量、类别过滤和返回顺序 |

使用 [search 参数说明](https://milvus.io/api-reference/pymilvus/v3.0.x/MilvusClient/Vector/search.md) 核对 `data` 的层级。一次传入两个查询向量会产生两组结果，每组分别应用 `limit`。遍历时先按查询编号分组，再取每条结果的主键、分数和 `entity`。

## 排查一次空结果

先排除错误数据库和错误集合，再确认集合已经加载。对刚写入的记录，检查当前[一致性级别](https://milvus.io/docs/consistency.md)。在只含三条记录的练习库中可显式用 Strong 排查可见性，接着移除类别过滤并对照 [Top‑K 例子](./syntax/#example)。若按主键能读到而相似度排序异常，检查向量的字段顺序、归一化和模型版本，不宜仅增大返回条数。
