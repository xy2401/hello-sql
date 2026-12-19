# 写入、原子更新、幂等与删除

本页整理 Redis 变更类操作（C / U / D）的工程惯用法，覆盖基础写入、原子局部更新与 Lua 防竞态脚本、单键幂等令牌与 Streams 可靠消息流，以及无阻塞大键清理。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，实测结果见 [Redis 示例数据操作](../sample-data-ops)。

## 1. 基础写入与流式追加 {#insert}

- **标量与结构化写入**：`SET` 写入字符串/序列化载荷并建议显式附带过期策略（`EX` / `PX`）；`HSET` 支持单条命令批量写入多个字段；`ZADD` 维护有序分值集合。
- **Streams 事件流追加**：使用 `XADD` 追加带自动毫秒级序列 ID 的不可变事件，并用 `MAXLEN ~ N` 做近似裁剪（按整块宏节点释放内存，性能远高于精确裁剪）。

```text
# 1. 写入订单 Hash 与排行榜分值
HSET order:ORD-901 status "PAID" total_cents 18900 customer_id "C-101"
ZADD leaderboard:global 950 "player:42"

# 2. 向 Stream 追加事件并近似保留最新 10000 条
XADD stream:orders MAXLEN ~ 10000 * order_id "ORD-901" amount "18900"
```

---

## 2. 局部原子更新与 `EVAL` Lua 防竞态脚本 {#update}

- **单字段原子自增与局部改写**：计数累加用 `INCRBY` / `HINCRBY` / `ZINCRBY`；仅修改 Hash 单个字段用 `HSET`；仅在键已存在时乐观替换并取回旧值用 `SET ... XX GET`。
- **跨字段条件扣减（`EVAL` Lua 原子脚本）**：当需要先检查当前库存/限流配额是否充足、扣减后再同步写审计流水时，使用 **`EVAL`** Lua 脚本在服务端单线程原子执行，彻底消除并发读改写（Check-Then-Act）超卖竞态（所有访问的键必须通过 `KEYS[1..n]` 传入，严禁在脚本中硬编码拼接键名）。

```text
# 1. 仅当键存在时更新限流阈值并原子返回旧值
SET quota:app1 "500" XX GET

# 2. Hash 局部原子计数
HINCRBY metrics:20261001:0015 total 1

# 3. Lua 脚本原子检查并扣减库存（返回 1 表示成功，0 表示库存不足）
EVAL "local s = tonumber(redis.call('HGET', KEYS[1], 'stock') or '0'); if s < tonumber(ARGV[1]) then return 0 end; redis.call('HINCRBY', KEYS[1], 'stock', -tonumber(ARGV[1])); redis.call('XADD', KEYS[2], '*', 'sku', ARGV[2], 'delta', '-'..ARGV[1]); return 1" 2 "{sku:101}:inv" "{sku:101}:audit" 2 "SKU-101"
```

---

## 3. 单键幂等写（`SET NX EX`）与 Streams 消费组 {#upsert}

- **单键原子幂等锁与防重令牌**：严禁把 `SETNX` 与 `EXPIRE` 拆成两条命令（中间进程崩溃会产生永不过期死锁）！必须合并为单条原子命令 **`SET idem:pay:ORD-901 "1" NX EX 300`**；需要同时拿回旧值时叠加 **`GET`** 修饰符。
- **Streams 可靠消息流**：需要持久化消费进度与 ACK 确认的队列场景优先使用 **`XADD` + `XGROUP CREATE` + `XREADGROUP`**（配合 `XPENDING` / `XAUTOCLAIM` 接管超时未确认消息），替代无确认机制的 `LPUSH/BRPOP` 或即发即弃的 `PUBLISH`。

```text
# 1. 原子防重令牌（键不存在时写入并设 300 秒过期；已存在返回 nil）
SET idem:pay:ORD-901 "1" NX EX 300

# 2. 创建消费组并读取未投递新消息（>），处理完成后显式 XACK
XGROUP CREATE stream:orders cg-billing 0 MKSTREAM
XREADGROUP GROUP cg-billing worker-1 COUNT 5 STREAMS stream:orders >
XACK stream:orders cg-billing 1727740800000-0

# 3. 接管超过 60000ms 未确认的超时消息
XAUTOCLAIM stream:orders cg-billing worker-2 60000 0-0 COUNT 5
```

---

## 4. 安全删除、`UNLINK` 异步回收与 TTL 过期 {#delete}

- **严禁对大键执行同步 `DEL`**：删除百万级元素的 Hash / Set / ZSet / List 时，**严禁直接 `DEL`**（会在主线程同步释放全部内存节点导致秒级卡顿），必须改用后台异步回收线程命令 **`UNLINK <key>`**！
- **局部元素清理与自动过期**：小规模成员移除使用 `HDEL`、`SREM`、`ZREM` 或按分数窗口裁剪 `ZREMRANGEBYSCORE`；临时状态、会话与缓存统一配合 `EXPIRE` / `PEXPIREAT` 由惰性+定期淘汰机制回收（注意给批量生成的键 TTL 增加随机抖动，避免同秒集中过期引发毛刺）。

```text
# 1. 异步安全删除大键（立即从键空间摘除，后台线程释放内存）
UNLINK big:session:archive

# 2. 清理 ZSet 中过期的滑动窗口元素
ZREMRANGEBYSCORE rate:user:42 -inf 1727740740000

# 3. 为键设置 3600 秒 TTL
EXPIRE user:999 3600
```
