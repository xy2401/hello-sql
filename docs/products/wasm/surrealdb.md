# SurrealDB WASM

报名记录的 `student` 和 `course` 字段存着学员和课程的记录链接。要把它们显示成一张可读的名单，可以沿链接取出两个对象的字段。

## 从一条报名记录出发

打开 [SurrealDB 记录链接实验](/playground/surrealdb?example=record-links)，运行预置的 SurrealQL。筛选条件 `course = course:sql` 中的 `course:sql` 是一条具体的课程记录。初始数据有两条报名信息。

| 学员 | 课程 | 状态 |
| --- | --- | --- |
| 小陈 | SQL 从入门到进阶 | `active` |
| Grace | SQL 从入门到进阶 | `completed` |

在编辑器中运行以下查询，把原始链接和解析后的姓名放在同一行。

```sql
SELECT student, student.name AS learner, course, course.title AS title
FROM enrollment
WHERE course = course:sql AND status = 'active';
```

此时只剩小陈。对照 `student` 和 `learner`，可以看到 `person:chen` 与「小陈」的对应关系。再把课程改成 `course:transaction`，应查到王宁。

## 为什么重开后数据不同

本站使用 `@surrealdb/wasm` 3.0.3。临时工作区连接 `mem://`，本地持久工作区用 `indxdb://` 在 IndexedDB 中保存数据。打开同名工作区前，请核对当前网站的协议、主机和端口。其他版本的持久化方式可能不同，请按 [官方 WASM 引擎文档](https://surrealdb.com/docs/reference/javascript/engines/wasm) 对应版本核对。

工作台在浏览器 Worker 内运行嵌入式引擎。要比较远程连接、鉴权和服务端配置，参见 [SurrealDB 产品手册](/products/surrealdb/)。更多查询示例见 [记录与关联](/reference/surrealdb)。
