# Oracle SQL 常用查询与调优语法

本页结合 Oracle Database 19c LTS、21c、23ai 与 26ai 的核心演进，梳理 Oracle SQL 在空串语义、游标翻页、物化 HLL 去重、层级查询与 `QUALIFY`、原生二进制 `JSON`、`MERGE` 约束以及 `DBMS_XPLAN.DISPLAY_CURSOR` 真实计划剖析中的高频准则（跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，官方 26ai 容器实测结果与游标执行计划见 [示例数据操作](../sample-data-ops)）。

## 1. 空串等价 `NULL`、`IN` 列表上限与深分页 {#pagination}

- **空字符串 `''` 等同 `NULL`（头号迁移红线）**：在 Oracle `VARCHAR2` / `NVARCHAR2` 中，写入空串 `''` 会被直接存为 `NULL`！因此 **`WHERE col = ''` 或 `col <> ''` 结果恒为 `UNKNOWN`（0 行）**，必须统一写 `WHERE col IS NULL` / `IS NOT NULL`。
- **`NULL` 排序与安全相等**：默认 **`ASC` 置底（视 `NULL` 最大）、`DESC` 置顶**，原生支持 `NULLS FIRST` / `NULLS LAST`。无原生 `IS NOT DISTINCT FROM` 关键字，空值安全相等惯用 **`DECODE(a, b, 1, 0) = 1`**（`DECODE` 内部将两个 `NULL` 视为相等！）。
- **`IN` 列表元素上限演进**：Oracle ≤21c 中单次 `col IN (v1, v2, ...)` 硬上限为 **1,000 项**（超限报 `ORA-01795`）；**Oracle 23ai / 26ai 已将该上限大幅放宽至 65,535 项**（超大集合仍建议绑定临时表或集合类型）。
- **分页写法**：12c+ 支持标准 `OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`；深分页不支持 `(ts, id) < (:ts, :id)` 不等式行比较，须展开为 `OR` 游标条件：

```sql
-- 1. 空值安全相等：两侧同为 NULL 时 DECODE 返回 1
SELECT id, email
FROM users
WHERE DECODE(referrer_code, :input_code, 1, 0) = 1;

-- 2. 复合索引深分页（命中 (status, created_at DESC, id DESC) 多范围索引扫描）
SELECT id, order_no, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at < :last_ts OR (created_at = :last_ts AND id < :last_id))
ORDER BY created_at DESC, id DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

---

## 2. 条件聚合、可卷起 HLL 去重与 `WIDTH_BUCKET` 分桶 {#aggregation}

- **条件聚合**：传统版本使用 `COUNT(CASE WHEN cond THEN 1 END)`；**Oracle 23.26.1+ 已支持标准 `FILTER (WHERE ...)` 子句**（注意 `FILTER` 内**不允许包含子查询**）。
- **可物化卷起的近似去重**：除单次查询 `APPROX_COUNT_DISTINCT(col)` 外，Oracle 提供 **`APPROX_COUNT_DISTINCT_DETAIL` + `TO_APPROX_COUNT_DISTINCT` + `APPROX_COUNT_DISTINCT_AGG`** 三件套——可先按“天+维度”把 HLL 二进制草图存入物化视图，上层再按周/月任意上卷合并 UV 而无需重扫明细表！
- **分桶与空桶补零**：数值等宽分桶原生提供 `WIDTH_BUCKET(expr, min_val, max_val, num_buckets)`（左闭右开，低于下界返 `0`，高于等于上界返 `num_buckets + 1`）；时间轴空桶补零常用 `CONNECT BY LEVEL <= N` 生成连续刻度后 `LEFT JOIN`：

```sql
-- 利用 CONNECT BY LEVEL 生成 24 个 15 分钟刻度轴 + HLL 近似去重
WITH spine AS (
  SELECT TIMESTAMP '2026-10-01 00:00:00' + NUMTODSINTERVAL((LEVEL - 1) * 15, 'MINUTE') AS bucket
  FROM dual
  CONNECT BY LEVEL <= 24
),
agg AS (
  SELECT
    TIMESTAMP '2026-10-01 00:00:00' +
      NUMTODSINTERVAL(FLOOR(( EXTRACT(HOUR FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) * 60
                            + EXTRACT(MINUTE FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) ) / 15) * 15, 'MINUTE') AS bucket,
    COUNT(*) AS total_cnt,
    SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) AS err_cnt,
    APPROX_COUNT_DISTINCT(user_id) AS approx_uv
  FROM access_logs
  WHERE created_at >= TIMESTAMP '2026-10-01 00:00:00'
    AND created_at <  TIMESTAMP '2026-10-01 06:00:00'
  GROUP BY
    TIMESTAMP '2026-10-01 00:00:00' +
      NUMTODSINTERVAL(FLOOR(( EXTRACT(HOUR FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) * 60
                            + EXTRACT(MINUTE FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) ) / 15) * 15, 'MINUTE')
)
SELECT s.bucket, NVL(a.total_cnt, 0) AS total_cnt, NVL(a.err_cnt, 0) AS err_cnt, NVL(a.approx_uv, 0) AS approx_uv
FROM spine s
LEFT JOIN agg a ON s.bucket = a.bucket
ORDER BY s.bucket;
```

---

## 3. `APPLY`/`LATERAL`、`CONNECT BY NOCYCLE` 与窗口 `QUALIFY` {#joins-window}

- **横向关联**：Oracle 12c+ 同时支持标准 `LATERAL (...)` 以及 `CROSS APPLY` / `OUTER APPLY`。
- **递归层级遍历**：
  - 既支持标准递归 CTE（注意**不写 `RECURSIVE` 关键字**，直接写 `WITH tree (id, parent_id, lvl) AS (...) CYCLE id SET is_cycle TO 'Y' DEFAULT 'N'`）；
  - 也提供极简专有语法 `START WITH ... CONNECT BY NOCYCLE PRIOR id = parent_id`，搭配 `SYS_CONNECT_BY_PATH(name, '/')` 一行输出完整面包屑路径。
- **分组 Top-N 与 `IGNORE NULLS`**：
  - **Oracle AI Database 26ai 起正式支持 `QUALIFY` 子句**（19c/23ai 使用子查询 + `ROW_NUMBER()`；仅取每组最新单值时用 `MAX(val) KEEP (DENSE_RANK FIRST ORDER BY ts DESC)` 性能极佳且免子查询）。
  - 窗口函数原生支持 `IGNORE NULLS`（如 `LAST_VALUE(val IGNORE NULLS) OVER (...)`）。

```sql
-- 1. CONNECT BY NOCYCLE 防环层级遍历
SELECT id, parent_id, LEVEL AS depth,
       SYS_CONNECT_BY_PATH(dept_name, '/') AS full_path,
       CONNECT_BY_ISCYCLE AS has_cycle
FROM departments
START WITH parent_id IS NULL
CONNECT BY NOCYCLE PRIOR id = parent_id;

-- 2. KEEP (DENSE_RANK FIRST) 单趟聚合直接取每台设备的最新上报状态与对应时间
SELECT
  device_id,
  MAX(reported_at) AS latest_time,
  MAX(status_code) KEEP (DENSE_RANK FIRST ORDER BY reported_at DESC, event_id DESC) AS latest_status
FROM device_events
GROUP BY device_id;
```

---

## 4. 原生 `JSON`、`MERGE` 约束、23ai `RETURNING` 与 Oracle Text {#json-upsert-fts}

- **二进制 `JSON` 与数组检索**：
  - 21c+ 建表应优先使用原生二进制 **`JSON` 数据类型**（OSON 格式，解析与局部更新远快于旧版 `CLOB/BLOB IS JSON`）。
  - 保留空数组父行展开：`LEFT OUTER JOIN JSON_TABLE(doc, '$.items[*]' COLUMNS (...)) ON 1 = 1`；
  - 同元素多条件匹配：`JSON_EXISTS(doc, '$.items[*]?(@.qty > 5 && @.price < 100)')`，可建立 Multivalue Index 或 JSON Search Index 加速；
  - 原子局部更新推荐使用声明式 **`JSON_TRANSFORM(doc, SET '$.quota' = 200, APPEND '$.tags' = 'vip')`**。
- **`MERGE` 两大铁律与 23ai+ `MERGE RETURNING`**：
  1. **`WHEN MATCHED THEN UPDATE SET` 中严禁修改 `ON (...)` 子句引用过的关联列**（报 `ORA-38104`）；
  2. **`USING` 源数据集对于同一目标行若出现多条匹配记录，会直接抛 `ORA-30926: unable to get a stable set of rows`**（源表入 `MERGE` 前必须先去重！）。
  3. **Oracle 23ai+** 起，`UPDATE` 与 `MERGE` 原生支持在 `RETURNING` 中同时引用变更前后的 **`OLD.col` 与 `NEW.col`**。
- **Oracle Text 中文全文检索**：建立 `INDEXTYPE IS CTXSYS.CONTEXT` 索引时，中文词法分析器首选 **`CHINESE_LEXER`**（或 `CHINESE_VGRAM_LEXER`），多语言混排选 `WORLD_LEXER`。**核心陷阱：默认 `CONTEXT` 索引在 DML 提交后不会自动同步倒排表**！必须在索引参数声明 `PARAMETERS ('LEXER my_cn_lexer SYNC (ON COMMIT)')` 或由后台作业定时调用 `CTX_DDL.SYNC_INDEX`。

```sql
-- Oracle 23ai+：安全去重后的 MERGE + RETURNING OLD/NEW（23ai 还支持无 INTO 的直接结果集或绑定变量）
MERGE INTO inventory tgt
USING (SELECT 'SKU-100' AS sku, 20 AS add_qty FROM dual) src
ON (tgt.sku = src.sku)
WHEN MATCHED THEN
  UPDATE SET tgt.stock = tgt.stock + src.add_qty, tgt.updated_at = SYSTIMESTAMP
WHEN NOT MATCHED THEN
  INSERT (sku, stock, updated_at) VALUES (src.sku, src.add_qty, SYSTIMESTAMP);
```

---

## 5. 执行计划黄金命令：`GATHER_PLAN_STATISTICS` + `DISPLAY_CURSOR` {#explain}

- **为什么不能只信 `EXPLAIN PLAN FOR`**：`EXPLAIN PLAN FOR` 不执行语句，也**不会做绑定变量窥探（Bind Peeking）**，且把所有绑定变量一律当 `VARCHAR2` 处理，经常与生产库游标缓存里实际跑的计划完全不同！
- **真实执行剖析黄金流程**：
  1. 在目标 SQL 中加入提示 `/*+ GATHER_PLAN_STATISTICS */`（或在会话级 `ALTER SESSION SET statistics_level = ALL;`）真实执行一次；
  2. 立即调用 `DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +outline +peeked_binds')` 拉取刚刚执行的真实游标计划（需具备 `V$SQL`、`V$SQL_PLAN`、`V$SQL_PLAN_STATISTICS_ALL` 查询权限）。
- **核心诊断指标**：
  - 对比 **`E-Rows`（优化器预估行数）** 与 **`A-Rows`（单次或累计实际行数）**：注意 `E-Rows` 是单次启动预估，需结合 **`Starts`** 列（即 `E-Rows * Starts` 对比 `A-Rows`）判断基数估算是否失真！
  - 查看 **`Buffers`**（一致性逻辑读块数）、**`Reads`**（物理磁盘读）、`OMem / 1Mem / Used-Mem`（排序或哈希工作区内存及落盘）；
  - 查看 `+peeked_binds` 确认首次硬解析窥探到的绑定变量值是否属于极端倾斜值（引发后续绑定变量自适应游标共享 ACS 问题）。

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
