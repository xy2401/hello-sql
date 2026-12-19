# 执行计划与调优红线

本页整理 Oracle Database 排查慢查询时的黄金剖析流程（`GATHER_PLAN_STATISTICS` + `DBMS_XPLAN.DISPLAY_CURSOR`）、核心诊断指标以及为何不能轻信 `EXPLAIN PLAN FOR`。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，官方 26ai 容器实测计划见 [Oracle 示例数据操作](../sample-data-ops)。

## 1. 黄金流程：`GATHER_PLAN_STATISTICS` + `DISPLAY_CURSOR` {#explain}

::: warning 为什么不能只信 `EXPLAIN PLAN FOR`
`EXPLAIN PLAN FOR` 不执行语句，也**不会做绑定变量窥探（Bind Peeking）**，且把所有绑定变量一律当 `VARCHAR2` 处理，经常与生产库游标缓存里实际跑的计划完全不同！
:::

真实执行剖析黄金流程分为两步（写语句测试后务必 `ROLLBACK`）：

1. 在目标 SQL 中加入提示 **`/*+ GATHER_PLAN_STATISTICS */`**（或在会话级 `ALTER SESSION SET statistics_level = ALL;`）真实执行一次；
2. 立即调用 **`DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +outline +peeked_binds')`** 拉取刚刚执行的真实游标计划（需具备 `V$SQL`、`V$SQL_PLAN`、`V$SQL_PLAN_STATISTICS_ALL` 查询权限）。

```sql
-- 1. 真实运行采集算子级统计（写语句测试后可 ROLLBACK）
SELECT /*+ GATHER_PLAN_STATISTICS */ id, order_no, total_amount
FROM orders
WHERE status = :b_status AND created_at >= :b_since
ORDER BY created_at DESC
FETCH FIRST 20 ROWS ONLY;

-- 2. 读取上一条游标的真实行数、逻辑读、连接顺序 Outline 与窥探到的绑定变量值
SELECT *
FROM TABLE(
  DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +outline +peeked_binds')
);
```

---

## 2. 核心诊断指标清单

拿到 `DISPLAY_CURSOR` 输出后，优先按以下三项定位根因：

1. **基数估算偏差（`E-Rows * Starts` vs `A-Rows`）**：`E-Rows` 是优化器对**单次启动**的预估行数，须乘以 **`Starts`** 列再对比累计实际行数 **`A-Rows`**，判断是否因统计信息过期或列相关性缺失导致估算失真。
2. **逻辑读、物理读与工作区落盘（`Buffers`、`Reads`、`OMem / 1Mem / Used-Mem`）**：`Buffers` 为一致性逻辑读块数，`Reads` 为物理磁盘读；检查 `Used-Mem` 是否触发单趟或多趟磁盘溢写（`1-Pass` / `Multi-Pass`）。
3. **绑定变量窥探与倾斜（`+peeked_binds`）**：核对首次硬解析窥探到的绑定变量值是否属于极端倾斜值，排查是否引发自适应游标共享（ACS）计划抖动。
