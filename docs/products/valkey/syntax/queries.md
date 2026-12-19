# 常用查询与游标扫描

本页聚焦 Valkey 9.0 **只读查询（R）**的高频写法，涵盖空键与二进制安全语义、带 `TYPE` 过滤的渐进 `SCAN`、`ZRANGE` 分数游标分页、Hash/`HTTL` 读取以及字典序前缀检索。写操作与 `HEXPIRE` 见 [写入、字段级 TTL 与幂等](./writes)，统计与榜单见 [去重分桶、关联组装与榜单](./analytics)。

## 1. 空值语义、`SCAN` 类型过滤游标与 `ZRANGE` 游标分页 {#pagination}

- **空键与字段缺失**：不存在的键或 Hash 字段返回 `nil`（JSON 映射为 `null`），与空串 `""` 严格区分；键名与字符串值按二进制字节数组（Binary-Safe）精确区分大小写（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）。
- **带 `TYPE` 过滤的渐进 `SCAN`**：线上排查特定结构的键空间时，使用 **`SCAN 0 MATCH session:* COUNT 200 TYPE hash`** 渐进游标遍历，严禁执行 `KEYS *`（遍历期间如遇扩容可能出现少量重复键，调用方应幂等去重）。
- **排行榜深分页**：统一使用 **`ZRANGE key max min BYSCORE REV WITHSCORES LIMIT 0 count`** 实现无惧高频插入漂移的分数游标翻页。

```text
# 1. 按类型过滤渐进扫描所有会话 Hash 键
SCAN 0 MATCH session:* COUNT 200 TYPE hash

# 2. 按分数游标倒序分页（无惧并发插入引起的偏移漂移）
ZRANGE leaderboard:global 950 -inf BYSCORE REV WITHSCORES LIMIT 0 5
```

---

## 2. Hash 字段投影、`HTTL` 与结构化读取 {#json}

- **按需字段投影与字段级 TTL 检查**：读取宽 Hash 时优先用 `HMGET` 精准拉取所需字段，避免误对大 Hash 执行 `HGETALL` 触发 `LARGE-REPLY` 告警；配合 Valkey 9.0 原生 **`HTTL`** 一次核验多个字段的剩余生存秒数（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）。
- **JSON 模块扩展**：若启用官方 `valkey-json` 模块，可使用 `JSON.GET` 配合 JSONPath 精准读取嵌套对象与数组元素，减少大载荷网络传输。

```text
# 1. 按需投影会话字段并查看字段独立过期剩余秒数
HMGET user:1001:sessions mobile_token web_token
HTTL user:1001:sessions FIELDS 2 mobile_token web_token

# 2. 若启用 valkey-json 模块，用 JSONPath 读取嵌套数组
JSON.GET order:ORD-801 '$.items[?(@.qty>=2)]'
```

---

## 3. 字典序前缀与全文检索 {#text}

- **同分 ZSet 字典序前缀检索**：成员分数一致时，使用 `ZRANGE ... BYLEX` 在 `O(log N + M)` 内完成前缀补全（跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）。
- **全文与向量扩展**：复杂分词全文检索、多条件过滤与向量相似度检索可结合 `valkey-search` 模块，或将全文检索下推至专用搜索引擎，避免在内存中用 `SCAN` 全扫做模糊匹配。

```text
# 同分 ZSet 字典序前缀补全（返回以 "valkey" 开头的前 10 项）
ZRANGE autocomplete:terms [valkey [valkey\xff BYLEX LIMIT 0 10
```
