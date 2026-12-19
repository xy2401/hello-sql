# 常用查询与游标扫描

本页聚焦 Redis **只读查询（R）**与渐进遍历的高频模式，涵盖空值语义与缓存穿透防护、`SCAN` 渐进游标、`ZRANGE` 深分页、Hash/JSONPath 读取与字典序前缀检索。变更操作见 [写入、原子更新与幂等](./writes)，统计与榜单见 [去重分桶、关联组装与榜单](./analytics)。

## 1. 空值穿透防护、`SCAN` 渐进游标与 `ZRANGE` 深分页 {#pagination}

- **空键/缺失语义与缓存穿透防护**：键或 Hash 字段不存在时统一返回 `nil`（RESP3 `null`）；空字符串 `""` 是合法的 0 字节值，与不存在严格区分（`EXISTS key` 返回 `1` vs `0`）。线上防缓存穿透应对不存在的业务 ID 写入短 TTL 哨兵串（如 `SET user:999 "__NULL__" EX 60`）或前置布隆过滤器（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）。
- **严禁在线上执行 `KEYS *`**：`KEYS` 会一次性遍历几百万键导致主线程卡死数秒触发集群主从切换；必须改用基于高位反转二进制游标的 **`SCAN cursor MATCH prefix:* COUNT 200`** 渐进迭代（注意 `SCAN` 在字典扩容/缩容期间可能返回少量重复键，调用方需幂等去重）。
- **排行榜与时间流深分页（`ZRANGE` 统一语法）**：Redis 6.2+ 已由单一 **`ZRANGE`** 命令统一取代旧版 `ZREVRANGE` / `ZRANGEBYSCORE`——偏移分页加 `REV LIMIT offset count`，高并发滚动游标分页用 **`BYSCORE REV LIMIT 0 count`**：

```text
# 1. 渐进遍历订单键空间（循环调用直至返回游标 0）
SCAN 0 MATCH order:* COUNT 200

# 2. 按分数区间倒序游标分页（取 <= 950 分的前 5 名及分数）
ZRANGE leaderboard:global 950 -inf BYSCORE REV WITHSCORES LIMIT 0 5

# 3. 按排名偏移取第 1~4 名
ZRANGE leaderboard:global 0 3 REV WITHSCORES
```

---

## 2. Hash 字段投影与 RedisJSON 读取 {#json}

对宽对象或嵌套文档读取时，应按需拉取目标字段而非整对象回传（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）：

- **Hash 按需字段投影**：小对象或已知字段集合优先用 `HMGET` 精准取列；字段数未知且可能上万的 Hash **严禁直接 `HGETALL`**（易造成大响应阻塞与网络抖动），改用 `HSCAN` 分批拉取。
- **RedisJSON JSONPath 读取**：Redis 8 原生集成 JSON 数据类型，可直接按 JSONPath 过滤数组元素并只返回命中子树，避免把整份 JSON 拉回客户端反序列化。

```text
# 1. Hash 精准字段投影（不存在的字段位置返回 nil）
HMGET order:ORD-901 status total_cents customer_id

# 2. RedisJSON 按 JSONPath 提取单价 >= 200 的明细项
JSON.GET order_doc:ORD-901 '$.items[?(@.qty>=2 && @.unit_price>=200)]'
```

---

## 3. 字典序前缀与全文检索 {#text}

Redis 原生数据结构不带内置分词倒排索引，前缀补全与全文检索需按场景选型（跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）：

- **同分 ZSet 字典序前缀补全（`BYLEX`）**：当 Sorted Set 所有成员分数相同时（如全为 `0`），成员按字节字典序排列，可用 `ZRANGE ... BYLEX` 在 `O(log N + M)` 复杂度下完成高效前缀检索。
- **多字段二级索引与全文检索**：需要分词、相关性打分、数值区间与多条件组合检索时，使用 Redis 8 内置的 Query Engine（RediSearch，`FT.CREATE` / `FT.SEARCH`）直接对 Hash 或 JSON 建倒排/向量索引，避免在应用层维护脆弱的手工索引。

```text
# 1. 同分 ZSet 字典序前缀检索（取以 "redis" 开头的最多 10 个词条）
ZRANGE autocomplete:terms [redis [redis\xff BYLEX LIMIT 0 10

# 2. RediSearch 全文与数值区间组合查询
FT.SEARCH idx:products "@title:(nvme|ssd) @price:[100 500]" SORTBY price ASC LIMIT 0 10
```
