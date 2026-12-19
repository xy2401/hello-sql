# SurrealDB 记录与关联

[SurrealDB 产品总览](/products/surrealdb/) · [命令行会话](/products/surrealdb/cli) · [服务端版本演进](/products/surrealdb/version/)

一条报名记录要同时展示学员姓名和课程名。在关系表中需要把外键连接到两张表，本页用 SurrealDB 的记录链接实现同一个需求。所有示例都可在本站的 SurrealDB WASM 临时工作区里手动运行。

## 认识样例

| 数据表 | 样例记录 | 关键字段 |
| --- | --- | --- |
| person | `person:chen` | 姓名、邮箱与角色 |
| course | `course:sql` | 标题、难度与讲师链接 |
| lesson | `lesson:join` | 课程链接、顺序、标题与分数 |
| enrollment | `enrollment:chen_sql` | 学员链接、课程链接与报名状态 |
| progress | `progress:chen_join` | 学员、章节、完成状态与位置 |

`course:sql` 是一个记录标识，`course` 是表名，`sql` 是这条记录的键。样本将这个标识存入章节的 `course` 字段，查询时直接按记录标识匹配。

## 先取一门课的章节

[载入章节查询](/playground/surrealdb?example=lesson-list) 并运行。预期得到 5 行，首章是「SELECT 与过滤」，末章是「窗口函数」。把条件中的 `course:sql` 替换成 `course:performance`，只剩「索引与执行计划」和「查询计划诊断」。这里的 `position` 决定章节顺序，`score` 才是分数。

## 沿链接读取字段

[载入报名查询](/playground/surrealdb?example=record-links) 会取出 `student.name` 和 `course.title`，前者从学员记录读取姓名，后者从课程记录读取标题。检查结果能否与下面两行对上。

| learner | status | title |
| --- | --- | --- |
| 小陈 | active | SQL 从入门到进阶 |
| Grace | completed | SQL 从入门到进阶 |

试着增加筛选条件 `AND status = 'active'`。这时只保留小陈的记录。再回到 [SQLite 多表连接课](/reference/learn/join-left)，观察连接键、输出字段和每行代表的业务对象有何差异。两种引擎使用各自的预置数据，报名总数不相同。

## 运行范围

这里验证记录标识、条件查询和关联读取。浏览器实验不演示服务端的多用户权限、备份、复制或集群故障切换。要了解当前工作区的数据存储方式，查看 [运行环境对比](/matrix/browser-wasm)。
