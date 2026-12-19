# 写入、字段级 TTL 与幂等

本页整理 Valkey 9.0 变更类操作（C / U / D）的高频实战准则，重点涵盖 **Hash 字段级独立 TTL（`HEXPIRE`）**、`SET NX EX` / `XX GET` 原子条件写、`EVAL` Lua 脚本防竞态、Streams 消费组以及 `UNLINK` 异步删键。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，实测结果见 [Valkey 示例数据操作](../sample-data-ops)。

## 1. 基础写入与 Streams 近似裁剪追加 {#insert}

- **基础数据结构写入**：`SET`、`HSET`、`ZADD`、`SADD` 均可单条命令批量写入；写入缓存键值建议显式携带过期时间防止内存泄漏。
- **Streams 消费组消息追加**：使用 **`XADD stream:orders MAXLEN ~ 10000 * ...`**（带 `~` 近似裁剪可按整块宏节点释放内存，性能远高于精确裁剪！）配合 **`XREADGROUP GROUP cg-billing worker-1 COUNT 5 STREAMS stream:orders >`** 实现可回溯、可确认的消息处理。

```text
# 1. 写入多端会话 Hash 与排行榜分值
HSET user:1001:sessions mobile_token "tok_m_01" web_token "tok_w_02"
ZADD leaderboard:global 980 "player:42"

# 2. 追加 Stream 事件并近似裁剪保留约 10000 条，再由消费组读取确认
XADD stream:orders MAXLEN ~ 10000 * order_id "ORD-801" status "PAID"
XREADGROUP GROUP cg-billing worker-1 COUNT 5 STREAMS stream:orders >
```

---

## 2. Hash 字段级独立过期（`HEXPIRE`）与局部更新 {#update}

- **Hash 字段级 TTL（大幅降低顶层 Key 元数据开销的杀手特性）**：
  - 传统方案为了让单个用户的多端会话 Token 或滑动时间桶单独过期，不得不拆成海量顶层 String 键 `sess:<uid>:<device>`（每个顶层键额外消耗数十字节 `dictEntry` 与 `expire` 字典开销）。
  - Valkey 原生支持对同一 Hash 内部的单个字段设置独立过期时间：**`HEXPIRE user:1001:sessions 3600 FIELDS 1 mobile_token`**（支持 `NX` / `XX` / `GT` / `LT` 条件修饰符），并用 **`HTTL user:1001:sessions FIELDS 2 mobile_token web_token`** 查看各字段剩余秒数！
- **原子局部增量与乐观替换**：数值计数使用 `HINCRBY` / `INCRBY` / `ZINCRBY`；仅在键已存在时更新并返回旧值使用 **`SET config:rate_limit "1200" XX GET`**。

```text
# 1. 仅为 Hash 内的 mobile_token 设置 3600 秒独立过期（支持 NX/XX/GT/LT）
HEXPIRE user:1001:sessions 3600 NX FIELDS 1 mobile_token
HTTL user:1001:sessions FIELDS 2 mobile_token web_token

# 2. 乐观替换已存在配置并原子返回旧值
SET config:rate_limit "1200" XX GET

# 3. 时间桶 Hash 局部累加
HINCRBY metrics:20261001:0015 total 1
```

---

## 3. `SET NX EX` 原子防重与 `EVAL` Lua 防竞态脚本 {#upsert}

- **原子防重与幂等锁**：幂等锁与请求去重统一写为单条原子命令 **`SET lock:order:801 "worker-1" NX EX 30`**，严禁拆分 `SETNX` 与 `EXPIRE`。
- **多键/跨结构复合校验扣减（`EVAL` Lua 脚本）**：令牌桶限流、库存防超卖等需要“读-判-写”的场景，使用 **`EVAL`** Lua 脚本在服务端原子完成；**脚本内访问的所有键必须显式通过 `KEYS[1..n]` 传入**，严禁在 Lua 代码中硬编码拼接键名（否则在 Cluster 模式下破坏槽位路由校验）。

```text
# 1. 单条原子分布式幂等锁
SET lock:order:801 "worker-1" NX EX 30

# 2. Lua 脚本原子检查余额并扣减（所有键显式传入 KEYS[1..n]）
EVAL "local bal = tonumber(redis.call('HGET', KEYS[1], 'balance') or '0'); if bal < tonumber(ARGV[1]) then return 0 end; redis.call('HINCRBY', KEYS[1], 'balance', -tonumber(ARGV[1])); return 1" 1 "{acct:42}:wallet" 500
```

---

## 4. `UNLINK` 异步删大键与字段/TTL 清理 {#delete}

- **始终用 `UNLINK` 替代同步 `DEL` 清理大键**：淘汰包含大量元素的 Hash / Set / ZSet / List 时，必须使用后台异步回收命令 **`UNLINK`**，避免同步 `DEL` 阻塞主事件循环。
- **局部清理与自动过期**：单个 Hash 字段淘汰既可用 `HDEL` 手动删除，也可在写入时直接用 `HEXPIRE` 交由引擎自动过期回收；滑动时间窗口成员用 `ZREMRANGEBYSCORE` 批量裁剪。

```text
# 1. 异步安全回收大键
UNLINK archive:metrics:2025

# 2. 精准移除 Hash 字段或过期 ZSet 成员
HDEL user:1001:sessions mobile_token
ZREMRANGEBYSCORE window:tenant:42 -inf 1727740740000
```
