# COMMANDLOG 与内存编码剖析

Valkey 9.0 在兼容传统慢日志的基础上引入了统一 **`COMMANDLOG`** 子系统，不仅能抓慢命令，还能直接定位造成网络与主线程抖动的超大请求和超大响应。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与编码对比见 [Valkey 示例数据操作](../sample-data-ops)。

## 1. 黄金剖析命令：`COMMANDLOG`、`OBJECT ENCODING` 与 `MEMORY USAGE` {#explain}

- **Valkey 增强型 `COMMANDLOG`（统一慢命令与大请求/大响应审计）**：
  - **`COMMANDLOG GET 10 SLOW`**：捕获执行耗时超阈值的慢命令（微秒，兼容传统 `SLOWLOG GET`）；
  - **`COMMANDLOG GET 10 LARGE-REQUEST`**：直接定位单次请求入参过大的异常写入（如单次批量塞入数十 MB 字符串或超大 Lua 入参）；
  - **`COMMANDLOG GET 10 LARGE-REPLY`**：揪出一次性返回几十 MB 响应（如误对大 Hash 执行 `HGETALL` 或无界 `LRANGE 0 -1`）的罪魁祸首！
- **内存编码核验与无阻塞清理**：
  - 用 **`OBJECT ENCODING <key>`** 与 **`MEMORY USAGE <key>`** 监控 **`intset` / `listpack`** 到 **`hashtable` / `skiplist`** 的编码膨胀拐点；
  - 淘汰确认的大键始终使用异步回收命令 **`UNLINK`** 替代同步阻塞的 `DEL`。

```text
# 1. 统一审计慢命令、大请求与大响应
COMMANDLOG GET 10 SLOW
COMMANDLOG GET 10 LARGE-REQUEST
COMMANDLOG GET 10 LARGE-REPLY

# 2. 核验底层编码（intset/listpack vs hashtable/skiplist）与真实内存字节数
OBJECT ENCODING user:1001:sessions
MEMORY USAGE user:1001:sessions SAMPLES 5

# 3. 发现大键后异步回收
UNLINK big:stale:hash
```
