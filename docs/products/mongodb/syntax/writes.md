# 新增、更新、Upsert 与删除

本页整理 MongoDB 变更类操作（C / U / D）的高频写法，涵盖单条与批量写入、局部原子更新与有界数组、高并发幂等 Upsert 以及安全删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. 新增与批量写入 {#insert}

- **单条写入**：`insertOne(doc)` 返回 `{ acknowledged, insertedId }`；未显式传入 `_id` 时驱动自动生成 `ObjectId`。
- **批量写入**：`insertMany(docs, { ordered: false })` 默认有序写入（遇错即停）；批量导入独立文档时建议设为 `ordered: false`，单条冲突不会阻断其余文档入库。

```javascript
// 1. 新增单条文档
db.movies.insertOne({
  title: 'Orbital Drift',
  year: 2026,
  genres: ['Sci-Fi'],
  createdAt: new Date()
});

// 2. 批量无序写入（部分主键冲突时继续写入其余文档）
db.movies.insertMany(
  [
    { title: 'Signal Zero', year: 2026, genres: ['Drama'] },
    { title: 'Deep Horizon', year: 2026, genres: ['Sci-Fi'] }
  ],
  { ordered: false }
);
```

---

## 2. 局部原子更新与有界数组 {#update}

`updateOne` / `updateMany` 默认强制使用原子修改操作符（防止整文档意外覆盖）。返回值中 `matchedCount` 表示命中条件数，`modifiedCount` 表示实际发生值变更的文档数：

```javascript
// 修改标量字段、自增计数并向数组去重追加标签
db.movies.updateOne(
  { _id: ObjectId('573a1390f29313caabcd42e8') },
  {
    $set: { 'imdb.rating': 7.6, updatedAt: new Date() },
    $inc: { 'imdb.votes': 1 },
    $addToSet: { genres: 'Classic' }
  }
);

// 向数组批量追加并仅保留最新 20 条子记录（防止无界数组突破 16MB 文档上限）
db.movies.updateOne(
  { _id: ObjectId('573a1390f29313caabcd42e8') },
  {
    $push: {
      recentViews: {
        $each: [{ userId: 'u_102', at: new Date() }],
        $sort: { at: -1 },
        $slice: 20
      }
    }
  }
);

// 批量更新符合条件的文档
db.movies.updateMany(
  { year: 1999, rated: { $exists: false } },
  { $set: { rated: 'UNRATED' } }
);
```

---

## 3. 幂等 Upsert、并发 `E11000` 重试与部分唯一索引 {#upsert}

高并发下的 `upsert: true` 必须遵循三项工程守则：

1. **必须建唯一索引兜底**：配合 `$setOnInsert` 区分首次创建字段与每次更新字段。
2. **捕获 `E11000` 重试 1 次**：当过滤条件不是纯粹的唯一索引单点等值（或并发首次插入撞上唯一键）时，`upsert` 仍可能抛出 `E11000 duplicate key error`；应用层捕获 `code === 11000` 后立即重试 1 次即可转为命中更新。
3. **可选唯一字段用部分唯一索引（Partial Unique Index）**：避免多条缺失/空值文档都在唯一索引上撞上 `null` 键冲突：

```javascript
// 可选手机号唯一约束：仅对实际存在 string 类型 phone 的文档强制唯一
db.users.createIndex(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);

// 1. 仅需写入确认时使用 updateOne + upsert（配合 (metricDate, service) 唯一复合索引）
db.daily_metrics.updateOne(
  { metricDate: '2026-10-01', service: 'search-api' },
  {
    $inc: { requestCount: 1 },
    $set: { updatedAt: new Date() },
    $setOnInsert: { createdAt: new Date() }
  },
  { upsert: true }
);

// 2. 需要原子获取更新后（或更新前）完整文档时使用 findOneAndUpdate
db.daily_metrics.findOneAndUpdate(
  { metricDate: '2026-10-01', service: 'search-api' },
  {
    $inc: { requestCount: 1 },
    $set: { updatedAt: new Date() },
    $setOnInsert: { createdAt: new Date() }
  },
  { upsert: true, returnDocument: 'after' }
);
```

---

## 4. 删除、原子返回被删文档与 TTL 过期 {#delete}

- **单条 / 批量删除**：`deleteOne(filter)` 与 `deleteMany(filter)` 返回 `{ acknowledged, deletedCount }`；**切忌漏传过滤条件写 `deleteMany({})` 清空集合**（整表清空应使用 `drop()`，避免产生海量 Oplog）。
- **原子返回并删除**：任务队列消费或审计删除用 `findOneAndDelete(filter, { sort })`，保证并发下同一文档只会被一个消费者拿走。
- **自动过期清理**：日志、验证码、会话等按时间过期的文档，优先建 **TTL 索引**交由后台线程自动清理，而非定时跑大范围 `deleteMany`。

```javascript
// 1. 原子弹出最早的一条待处理任务
db.jobs.findOneAndDelete(
  { status: 'queued' },
  { sort: { createdAt: 1, _id: 1 } }
);

// 2. 创建 TTL 索引：文档在 expiresAt 时刻后由后台自动过期删除
db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
```
