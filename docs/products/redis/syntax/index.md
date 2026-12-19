# Redis 常用操作模式与性能剖析语法

Redis 8.2 是基于单线程事件循环（配合多线程网络 I/O）的高性能内存多数据结构存储。由于没有通用 SQL 优化器替慢语句兜底，**每一条命令的时间复杂度 `O(1)` vs `O(N)` 直接决定了是否会阻塞整个实例**。本页对标关系库 5 大核心场景，梳理 Redis 在渐进游标扫描、`ZSET` 有序分页、`PFCOUNT` (HyperLogLog) 去重、`Streams` 消费组、Lua 原子幂等写入及内存编码/耗时剖析中的黄金准则（Valkey 分支对照见 [Valkey 常用操作语法](/products/valkey/syntax/)，容器实测结果与底层编码剖析见 [示例数据操作](../sample-data-ops)）。

## 1. 空值穿透防护、`SCAN` 渐进游标与 `ZRANGE` 深分页 {#pagination}

- **空键/缺失语义与缓存穿透防护**：键或 Hash 字段不存在时统一返回 `nil`（RESP3 `null`）；空字符串 `""` 是合法的 0 字节值，与不存在严格区分（`EXISTS key` 返回 `1` vs `0`）。线上防缓存穿透应对不存在的业务 ID 写入短 TTL 哨兵串（如 `SET user:999 "__NULL__" EX 60`）或前置布隆过滤器。
- **严禁在线上执行 `KEYS *`**：`KEYS` 会一次性遍历几百万键导致主线程卡死数秒触发集群主从切换；必须改用基于高位反转二进制游标的 **`SCAN cursor MATCH prefix:* COUNT 200`** 渐进迭代（注意 `SCAN` 在字典扩容/缩容期间可能返回少量重复键，调用方需幂等去重）。
- **排行榜与时间流深分页（`ZRANGE` 统一语法）**：Redis 6.2+ 已由单一 **`ZRANGE`** 命令统一取代旧版 `ZREVRANGE` / `ZRANGEBYSCORE`——偏移分页加 `REV LIMIT offset count`，高并发滚动游标分页用 **`BYSCORE REV LIMIT 0 count`**：

```text
# 1. 按分数区间倒序游标分页（取 <= 950 分的前 5 名及分数）
ZRANGE leaderboard:global 950 -inf BYSCORE REV WITHSCORES LIMIT 0 5

# 2. 按排名偏移取第 1~4 名
ZRANGE leaderboard:global 0 3 REV WITHSCORES
```

---

## 2. HyperLogLog 常数内存去重（`PFADD`/`PFCOUNT`）与 Hash 分桶计数 {#aggregation}

- **12 KB 解决亿级 UV 去重**：用 `SADD` 集合存千万级用户 ID 会消耗数百 MB 内存；改用原生 **HyperLogLog**（`PFADD uv:20261001:0015 usr-01 usr-02`、`PFCOUNT`、跨桶合并 `PFMERGE uv:daily uv:0000 uv:0015`），每个时间桶最多仅占 **12 KB** 内存（标准误差 `0.81%`）！
- **多指标原子分桶计数**：将同一 15 分钟窗口的多项指标聚合在单个 Hash 键（如 `metrics:20261001:0015`）中，利用 `HINCRBY metrics:20261001:0015 total 1`、`HINCRBY ... err_5xx 1` 原子累加——字段数较少时底层采用紧凑连续内存 **`listpack`** 编码，比拆成几十个独立 String 键节省 60%+ 字典元数据开销。

---

## 3. Pipeline 批量多键组装、`ZINTER`/`ZUNION` 与分组 Top-N {#joins-window}

- **应用侧关联与 Pipeline 消除 RTT**：二级索引维护在 Set 或 ZSet（如 `idx:orders:VIP` 存放订单 ID），先取一页 ID，再通过 **Pipeline**（或同槽位 `MGET`）一次网络往返批量拉取 `order:<id>` Hash 详情（在 Redis Cluster 中跨键多键命令如 `MGET`/`SUNION` 要求所有键具有相同的 `{hash_tag}`，否则报 `CROSSSLOT` 错误！）。
- **集合交集与多维加权榜单**：利用 `ZUNIONSTORE` / `ZINTER` 支持 `WEIGHTS` 与 `AGGREGATE SUM|MAX` 实时合成日榜+周榜综合热度。

---

## 4. 幂等原子条件写（`SET NX EX`）与 Lua 脚本防竞态 {#json-upsert-fts}

- **单键原子幂等锁与防重令牌**：严禁把 `SETNX` 与 `EXPIRE` 拆成两条命令（中间进程崩溃会产生永不过期死锁）！必须合并为单条原子命令 **`SET idem:pay:ORD-901 "1" NX EX 300`**（或需要同时拿回旧值时加 **`GET`** 修饰符：`SET quota:app1 "500" XX GET`）。
- **跨字段条件扣减（`EVAL` Lua 原子脚本）**：当需要先检查当前库存/限流配额是否充足、扣减后再同步写审计流水时，使用 `EVAL` Lua 脚本在服务端单线程原子执行，彻底消除并发读改写（Check-Then-Act）超卖竞态。
- **Streams 可靠消息流**：需要持久化消费进度与 ACK 确认的队列场景优先使用 **`XADD` + `XGROUP CREATE` + `XREADGROUP`**（配合 `XPENDING` / `XAUTOCLAIM` 接管超时未确认消息），替代无确认机制的 `LPUSH/BRPOP` 或即发即弃的 `PUBLISH`。

---

## 5. 性能与内存剖析黄金命令：`SLOWLOG`、`LATENCY` 与 `OBJECT ENCODING` {#explain}

- **命令耗时与延迟尖峰诊断**：
  1. **`SLOWLOG GET 20`**：查看服务端纯命令执行时间（不含网络 RTT，单位微秒 `µs`）超过 `slowlog-log-slower-than`（默认 `10000 µs = 10 ms`）的慢命令；
  2. **`LATENCY LATEST` / `LATENCY DOCTOR`**：定位 AOF fsync 阻塞、Fork RDB 页表拷贝或大键过期集中清理引发的主线程毛刺。
- **大键（BigKey）与底层编码核验（黄金三件套）**：
  - **`OBJECT ENCODING <key>`**：核验小 Hash / 小 ZSet 是否命中紧凑的 `listpack`（一旦单个元素过大或元素数超 `hash-max-listpack-entries`，会不可逆退化为高内存开销的 `hashtable` / `skiplist`！）；
  - **`MEMORY USAGE <key> SAMPLES 5`**：精确评估单个键连同指针与分配器碎片的真实字节占用；
  - 删除百万级元素大键时**严禁直接 `DEL`**（阻塞主线程），必须改用后台异步回收线程命令 **`UNLINK <key>`**！
