# 📚 参考资料 {#参考资料}

## 学习与实践

<div class="reference-links">

- [📘 SQL 教程](/reference/learn/)
- [✍️ 在线练习](/reference/exercises/)
- [🔎 查询案例库](/reference/examples/)
- [🧩 数据库原理](/reference/internals/)
- [🗃️ 数据集](/reference/datasets/)
- [💼 业务实战](/reference/projects/)
- [🧭 数据库选型](/reference/selection/)
- [🗂️ 全部数据库](/products/)

</div>

## 小实验速查

| 我想验证 | 入口 | 第一次运行看什么 |
| --- | --- | --- |
| SQLite 查询 | [筛选高分章节](/playground/sqlite?example=select-basic) | 8 行，最高 97 分 |
| SQLite 事务 | [撤销加分](/playground/sqlite?example=transaction-rollback) | 在两个结果集间切换，查看回滚前后的值 |
| DuckDB 分析 | [汇总 CSV](/playground/duckdb?example=csv-analysis) | 5 笔销售汇成两天，金额为 200 和 220 |
| PostgreSQL 方言 | [PGlite 筛选 JSONB](/playground/pglite?example=jsonb-query) | 提取标题，将分数转为数值再排序 |
| SurrealDB 链接 | [查课程与学员](/playground/surrealdb?example=record-links) | 从报名记录沿两个链接读取字段 |
| IndexedDB 索引 | [查询作者 Ada](/playground/indexeddb?example=author-books) | 按作者取出两本书，再按评分降序显示 |

## 选一套数据开始

- [课程与报名](/reference/learn/) 适合从第一条查询走到完成率报表。
- [电商订单](/reference/datasets/) 适合练习订单金额、拆分付款和退款分析。
- [员工与仓储](/reference/datasets/operations) 可以练习层级和库存流水。
- [六个业务小案例](/reference/datasets/more) 可以练习漏斗、借阅、异常分析等任务。

## 运行环境和实测记录

- [🧪 实验台](/playground/) 与 [WASM 成熟度目录](/playground/catalog)
- [IndexedDB](/products/indexeddb/) 介绍浏览器的对象仓库与事务，[\*-WASM](/products/wasm/) 介绍四种数据库引擎。参阅[两者的区别与配合方式](./browser/)。
- [SurrealDB 记录与关联](./surrealdb) 用报名记录演示跨表查询。
- [查询案例库](/reference/examples/) 提供已采集的记录和执行计划。记录中的版本、样本与当前临时库可能不同。
- [手册示例](/products/?mode=manual) 提供查询步骤和预期结果。需要对照多种产品时，可以查看 [向量检索与过滤](/matrix/vector) 和 [分析与分布式 SQL](/matrix/architecture)。
