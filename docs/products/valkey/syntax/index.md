# Valkey 常用操作模式与性能剖析语法

Valkey 9.0 是由 Linux 基金会托管、完全开源（BSD-3-Clause）的高性能内存键值与多结构数据库（源自 Redis 7.2 分支并在多核异步 I/O 字典加速、内存效率与 **Hash 字段级独立 TTL** 等方向持续演进）。本页梳理 Valkey 9.0 在游标扫描、**`HEXPIRE` 字段级过期**、`ZSET` 分页、HyperLogLog 去重、`Streams` 消费组、Lua 原子幂等写入以及 `OBJECT ENCODING` / `COMMANDLOG` 剖析中的高频实战准则（与 Redis 基础命令对照见 [Redis 常用操作语法](/products/redis/syntax/)，容器实测结果与底层编码剖析见 [示例数据操作](../sample-data-ops)）。

## 1. 空值语义、`SCAN` 类型过滤游标与 `ZRANGE` 游标分页 {#pagination}

- **空键与字段缺失**：不存在的键或 Hash 字段返回 `nil`（JSON 映射为 `null`），与空串 `""` 严格区分；键名与字符串值按二进制字节数组（Binary-Safe）精确区分大小写。
- **带 `TYPE` 过滤的渐进 `SCAN`**：线上排查特定结构的键空间时，使用 **`SCAN 0 MATCH session:* COUNT 200 TYPE hash`** 渐进游标遍历，严禁执行 `KEYS *`。
- **排行榜深分页**：统一使用 `ZRANGE key max min BYSCORE REV WITHSCORES LIMIT 0 count` 实现无惧高频插入漂移的分数游标翻页。

---

## 2. Hash 字段级独立过期（`HEXPIRE` / `HTTL`）与 HLL 去重分桶 {#aggregation}

- **Hash 字段级 TTL（大幅降低顶层 Key 元数据开销的杀手特性）**：
  - 传统方案为了让单个用户的多端会话 Token 或滑动时间桶单独过期，不得不拆成海量顶层 String 键 `sess:<uid>:<device>`（每个顶层键额外消耗数十字节 `dictEntry` 与 `expire` 字典开销）。
  - Valkey 原生支持对同一 Hash 内部的单个字段设置独立过期时间：**`HEXPIRE user:1001:sessions 3600 FIELDS 1 mobile_token`**（支持 `NX` / `XX` / `GT` / `LT` 条件修饰符），并用 **`HTTL user:1001:sessions FIELDS 2 mobile_token web_token`** 查看各字段剩余秒数！
- **时间分桶与 HyperLogLog 常数内存去重**：15 分钟活跃设备去重使用 `PFADD` + `PFCOUNT` + `PFMERGE`（单桶封顶 12 KB），数值计数使用 `HINCRBY` 紧凑聚合在 `listpack` 编码的 Hash 桶中。

---

## 3. Pipeline 批量组装、Cluster `{hash_tag}` 与多维榜单合成 {#joins-window}

- **Pipeline 批处理与多键槽位对齐**：多键读取优先合并进单次 Pipeline 以将 `N` 次网络 RTT 压缩至 `1` 次；在分片集群模式下，涉及多键原子操作的命令（`MGET`、`ZINTER`、`PFMERGE`、`EVAL`）必须通过 **`{tenant_42}`** Hash Tag 确保相关键落入同一哈希槽（Slot 0–16383）。
- **实时加权集合运算**：通过 `ZINTER` / `ZUNIONSTORE` 对多维度评分 ZSet 做加权交并集计算分组或全局 Top-N。

---

## 4. `SET NX EX GET` 原子幂等写、`EVAL` 脚本与 Streams 流处理 {#json-upsert-fts}

- **原子防重与条件更新**：
  - 幂等锁与请求去重：`SET lock:order:801 "worker-1" NX EX 30`；
  - 乐观替换并返回旧值：`SET config:rate_limit "1200" XX GET`；
  - 多键/跨结构复合校验扣减（如令牌桶限流、库存防超卖）：使用 **`EVAL`** Lua 脚本在服务端原子完成“读-判-写”，脚本内访问的所有键必须显式通过 `KEYS[1..n]` 传入而严禁在 Lua 代码中硬编码拼接键名。
- **Streams 消费组**：使用 `XADD stream:orders MAXLEN ~ 10000 * ...`（带 `~` 近似裁剪可按整块宏节点释放内存，性能远高于精确裁剪！）配合 `XREADGROUP GROUP cg-billing worker-1 COUNT 5 STREAMS stream:orders >` 实现可回溯、可确认的消息处理。

---

## 5. 性能与内存剖析黄金命令：`COMMANDLOG`、`MEMORY USAGE` 与 `OBJECT ENCODING` {#explain}

- **Valkey 增强型 `COMMANDLOG`（统一慢命令与大请求/大响应审计！）**：
  - 除兼容传统 `SLOWLOG GET` 外，Valkey 新增了统一的 **`COMMANDLOG`** 子系统：
    - `COMMANDLOG GET 10 SLOW`：捕获执行耗时超阈值的慢命令（微秒）；
    - **`COMMANDLOG GET 10 LARGE-REQUEST`** 与 **`COMMANDLOG GET 10 LARGE-REPLY`**：直接揪出单次请求入参过大或一次性返回几十 MB 响应（如误对大 Hash 执行 `HGETALL`）的罪魁祸首！
- **内存编码核验与无阻塞清理**：
  - 用 `OBJECT ENCODING <key>` 与 `MEMORY USAGE <key>` 监控 `intset` / `listpack` 到 `hashtable` / `skiplist` 的编码膨胀拐点；
  - 淘汰大键始终使用异步回收命令 **`UNLINK`** 替代同步阻塞的 `DEL`。
