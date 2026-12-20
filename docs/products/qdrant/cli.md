# Qdrant 连接与执行

资料核对日期：2026-12-19。

Qdrant 的 REST 接口可用 `curl` 调用。本页面向已启动的本地开发服务，使用 6333 端口，依据[官方快速入门](https://qdrant.tech/documentation/quickstart/)整理。下文解释应查看的响应字段。[手册实测](/products/qdrant/#capture)使用 Python 标准库发出 REST 请求，保留了检索和更新结果。

## 从服务到集合

在 Bash 中设置变量，先执行两个没有写入效果的请求。

```bash
BASE=http://127.0.0.1:6333
curl -fsS "$BASE/"
curl -fsS "$BASE/collections"
```

第一条确认地址对应 Qdrant 实例，第二条查看当前身份可见的集合。若目标使用网关，确认路径前缀是否已包含在 BASE 中。需要认证时按部署要求由客户端注入凭据，不在网址里拼接密钥。gRPC 端口通常是 6334，不能用同一组 HTTP 请求直接访问。

## 检查一组具体数据

在完成[三条课程资料的写入](./syntax/#example)后，按集合名检查维度、度量与点记录。

```bash
BASE=http://127.0.0.1:6333
SET="$BASE/collections/course_vectors"
curl -fsS "$SET"
curl -fsS "$SET/points/2"
curl -fsS -X POST "$SET/points/count" \
  -H 'Content-Type: application/json' \
  -d '{"exact":true}'
```

在未追加其他数据的情况下，点数预期是 3，2 号点的 `kind` 是 `video`。检查记录存在性时优先用主键读取。需要精确统计时使用 count 接口并设置 `exact`，不要用集合概览中估算的数量代替明细验收。接口参数见 [Count points](https://api.qdrant.tech/api-reference/points/count-points)。

## 不计算距离，先检查过滤条件

用 Scroll 仅取两本书的载荷，避免同时调试字段过滤、相似度和排序。

```bash
curl -fsS -X POST "$SET/points/scroll" \
  -H 'Content-Type: application/json' \
  -d '{"filter":{"must":[{"key":"kind","match":{"value":"book"}}]},
       "with_payload":true,"with_vector":false,"limit":10}'
```

预期 ID 集合为 1 和 3。存在更多记录时，读取响应中的 `next_page_offset` 并把它作为下一次 Scroll 的 `offset`，直到没有后续记录。Scroll 的遍历顺序不可解释成相似度排名。再用 [Query Points](https://api.qdrant.tech/api-reference/search/query-points) 对照分数。

## 排错顺序

- 收到 404 时，先核对集合名、网关路径和服务端版本。旧版服务可能没有统一的查询端点。
- 请求格式错误时，检查向量维度、JSON 中的数字类型、字段名和距离配置。排查时可临时去掉 `curl` 的 `-f` 以查看服务器返回的错误正文。
- 过滤为空时，先按 ID 检查载荷。字符串 `"1"` 和整数 `1` 属于不同类型。若启用了严格模式，另查过滤字段的索引定义。
