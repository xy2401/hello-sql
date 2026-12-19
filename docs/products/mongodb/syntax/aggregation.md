# MongoDB 聚合管道（Aggregation Pipeline）

聚合管道通过 `db.collection.aggregate([stage1, stage2, ...])` 将文档流依次送入各阶段做过滤、展开、分组、分桶、关联或窗口分析。

**管道编写与执行计划守则**：
1. **尽早过滤与排序**：紧贴集合起点的 `$match` 与 `$sort` 可以直接下推为索引扫描（`IXSCAN`）；在 `$unwind` 或 `$lookup` 之后再过滤会显著放大中间文档数。
2. **控制单阶段状态与文档体积**：单阶段默认内存上限 100MB，大数据集离线分析按需开启 `{ allowDiskUse: true }`；注意聚合表达式内不支持 `$exists`，判断字段缺失须写 `{ $eq: [{ $type: '$field' }, 'missing'] }`。
3. **区分预估与实测执行计划**：`explain('queryPlanner')` 仅返回优化器选定的逻辑计划而不执行取数；`explain('executionStats')`（或对比淘汰计划的 `'allPlansExecution'`）返回真实扫描键数与毫秒耗时（**对写操作执行 `explain()` 不会真正修改落盘数据**；当 `totalDocsExamined == 0` 且无 `FETCH` 阶段时即命中覆盖索引 `PROJECTION_COVERED`；MongoDB 8.3+ 额外提供 `peakTrackedMemBytes` 峰值内存指标；实测样例见 [示例数据操作](../sample-data-ops)）。

---

## 1. 分组统计与条件聚合 {#group}

`$group` 按 `_id` 表达式对离散键做汇总。常见模式是在同一次扫描中用 `$cond`（配合 `$$REMOVE` 忽略脏值或空值）同时计算总数、条件计数与条件均值（对应实测案例见 [示例数据操作 `13-year-report`](../sample-data-ops)）：

```javascript
// 按年份统计电影总数、高分电影数（>= 8.0）与有效数值评分均值
db.movies.aggregate([
  { $match: { year: { $type: 'number' } } },
  {
    $group: {
      _id: '$year',
      movieCount: { $sum: 1 },
      acclaimedCount: {
        $sum: { $cond: [{ $gte: ['$imdb.rating', 8.0] }, 1, 0] }
      },
      averageRating: {
        $avg: {
          $cond: [
            { $eq: [{ $type: '$imdb.rating' }, 'double'] },
            '$imdb.rating',
            '$$REMOVE'
          ]
        }
      }
    }
  },
  { $sort: { _id: -1 } },
  { $limit: 15 }
]);
```

- **高基数去重红线**：MongoDB **无内置原生 HyperLogLog 近似去重累加器**。对百万级以上高基数列（如 `userId`）严禁在单个 `$group` 内直接用 `$addToSet` 收集全量数组再 `$size`（极易触发 100MB 阶段内存溢出），应改用两级 `$group: [{ _id: { day: '$day', uid: '$userId' } }, { _id: '$_id.day', uv: { $sum: 1 } }]` 并开启 `allowDiskUse: true`。

---

## 2. 数组展开 `$unwind` {#unwind}

当需要对数组内部的每个元素分别计数或分组（如统计每位导演的作品数、每个订单项的销售额）时，先用 `$match` 过滤目标文档，再用 `$unwind` 将数组拆分为多条文档（跨库对照见 [JSON 与数组元素匹配](/matrix/sql-dialects#json-arrays)，实测案例见 [示例数据操作 `14-director-report`](../sample-data-ops)）：

```javascript
// 展开导演数组，统计作品数量排名前 10 的导演及平均评分
db.movies.aggregate([
  { $match: { directors: { $exists: true, $ne: [] }, year: { $type: 'number' } } },
  { $unwind: '$directors' },
  { $match: { directors: { $nin: [null, ''] } } },
  {
    $group: {
      _id: '$directors',
      movieCount: { $sum: 1 },
      averageRating: { $avg: '$imdb.rating' }
    }
  },
  { $sort: { movieCount: -1, _id: 1 } },
  { $limit: 10 }
]);
```

若需要保留数组为空、`null` 或缺失该字段的父文档（等价于 SQL `LEFT JOIN UNNEST`），必须传入对象形式 `{ $unwind: { path: '$directors', preserveNullAndEmptyArrays: true } }`。

---

## 3. 区间分桶 `$bucket`、`$bucketAuto` 与补零插值 {#bucket}

离散分类统计用 `$group`，而将连续数值（价格、耗时、评分）或时间戳切分为区间分布时，使用 `$bucket` 或 `$bucketAuto`（与其他数据库 `width_bucket`、`time_bucket`、`histogram` 的横向对比见 [聚合分组与区间分桶](/matrix/sql-dialects#group-vs-bucket)）：

| 阶段 | 切分依据 | 区间边界规则 | 适用场景与踩坑红线 |
| :--- | :--- | :--- | :--- |
| `$group` | 离散值或截断表达式（如 `$year`、`$dateTrunc`） | 相等归入同一组 | 按状态、类目、整日/整月汇总 |
| `$bucket` | 显式 `boundaries` 数组 | **左闭右开** `[lower, upper)`；越界归入 `default` | **未指定 `default` 时，只要遇到 1 条越界或类型不匹配文档就会直接报错中断！** |
| `$bucketAuto` | 目标桶数 `buckets: N`（可选 `granularity`） | 自动计算近似等频边界，末桶含上限 | 事先未知数据分布范围时的探索性直方图 / 分位数近似 |

```javascript
// 1. $bucket：按自定义评分档位统计（务必配置 default 兜底越界值！）
db.movies.aggregate([
  { $match: { 'imdb.rating': { $type: 'number' } } },
  {
    $bucket: {
      groupBy: '$imdb.rating',
      boundaries: [0, 6, 7, 8, 9, 10.1],
      default: 'out_of_range',
      output: {
        count: { $sum: 1 },
        avgVotes: { $avg: '$imdb.votes' }
      }
    }
  }
]);

// 2. $bucketAuto：将片长（runtime）自动划分为 5 个近似等文档数的区间
db.movies.aggregate([
  { $match: { runtime: { $type: 'number', $gt: 0 } } },
  {
    $bucketAuto: {
      groupBy: '$runtime',
      buckets: 5,
      output: {
        count: { $sum: 1 },
        avgRating: { $avg: '$imdb.rating' }
      }
    }
  }
]);
```

- **空桶补零与插值（`$densify` + `$fill`）**：
  - `$densify` 可按固定步长补齐缺失的数值或时间点，但**单个 `$densify` 阶段默认最多允许生成 500,000 条文档**（超限直接报错，严禁在无界时间跨度上做秒级补点）。
  - MongoDB 5.3+ 的 `$fill` 支持固定值补零（`{ value: 0 }`）、前向填充（`{ method: 'locf' }`）与线性插值（`{ method: 'linear' }`）；注意 **`linear` 线性插值要求 `sortBy` 只能是单一字段，且排序键在输入流中绝不能出现重复值**。
- **`ObjectId` 边界提示**：时间分桶应优先基于业务 `Date` 字段（配合 [`$dateTrunc`](#daily)）；仅在排查无独立时间字段的旧表时，才用 `ObjectId.createFromTime(unixSeconds)` 构造 `boundaries` 对 `_id` 做粗粒度区间统计。

---

## 4. 跨集合关联 `$lookup` 与递归图遍历 `$graphLookup` {#lookup}

需要跨集合拉取关联数据时，推荐使用带 `let` / `pipeline` 的受控 `$lookup`，在子管道内直接完成过滤、排序、裁剪字段与限制条数，避免把大量外部文档塞入单个父文档触碰 **16MB BSON 上限**（跨库对照见 [关联、子查询与递归 CTE](/matrix/sql-dialects#joins-cte)，实测案例见 [示例数据操作 `12-comments-report`](../sample-data-ops)）：

```javascript
// 1. 受控 $lookup：仅拉取每部高分电影最新的 3 条评论（需确保 comments.movie_id 有索引）
db.movies.aggregate([
  { $match: { year: 2015, 'imdb.rating': { $gte: 8.2 } } },
  {
    $lookup: {
      from: 'comments',
      localField: '_id',
      foreignField: 'movie_id',
      pipeline: [
        { $sort: { date: -1 } },
        { $limit: 3 },
        { $project: { _id: 0, name: 1, date: 1, text: 1 } }
      ],
      as: 'recentComments'
    }
  },
  { $project: { title: 1, 'imdb.rating': 1, recentComments: 1 } },
  { $limit: 5 }
]);

// 2. 层级递归遍历 $graphLookup（5.1+ 支持分片集合，超 100MB 自动溢写磁盘；注意输出数组不保序）
db.categories.aggregate([
  { $match: { _id: 'root_db' } },
  {
    $graphLookup: {
      from: 'categories',
      startWith: '$_id',
      connectFromField: '_id',
      connectToField: 'parentId',
      as: 'descendants',
      maxDepth: 5,
      depthField: 'level'
    }
  }
]);
```

---

## 5. 按时间粒度统计 `$dateTrunc` {#daily}

MongoDB 5.0+ 提供 `$dateTrunc`，可按 `year`、`quarter`、`month`、`week`、`day`、`hour`、`minute` 及 `binSize`（如每 15 分钟）对齐时间，并原生支持 IANA **时区（`timezone`）** 与周起始日（`startOfWeek`）：

```javascript
// 按东八区自然日统计评论量，并用 $densify + $fill 自动对无数据日期补 0
db.comments.aggregate([
  {
    $match: {
      date: {
        $gte: ISODate('2015-08-01T00:00:00+08:00'),
        $lt: ISODate('2015-08-08T00:00:00+08:00')
      }
    }
  },
  {
    $group: {
      _id: {
        $dateTrunc: { date: '$date', unit: 'day', timezone: 'Asia/Shanghai' }
      },
      commentCount: { $sum: 1 }
    }
  },
  {
    $densify: {
      field: '_id',
      range: {
        step: 1,
        unit: 'day',
        bounds: [
          ISODate('2015-08-01T00:00:00+08:00'),
          ISODate('2015-08-08T00:00:00+08:00')
        ]
      }
    }
  },
  {
    $fill: {
      sortBy: { _id: 1 },
      output: { commentCount: { value: 0 } }
    }
  },
  { $project: { _id: 0, day: '$_id', commentCount: 1 } },
  { $sort: { day: 1 } }
]);
```

---

## 6. 窗口计算与分组 Top-N {#window}

- **分组取前 N 条**：若只需汇总输出每组排名前 `N` 的记录，MongoDB 5.2+ 在 `$group` 中内置了 **`$topN`** / `$bottomN` 累加器，无需先把整组文档收集进大数组再 `$slice`。
- **不折叠原文档行的窗口分析与空值填充**：需要保留明细行并附带分区排名（`$rank`、`$denseRank`、`$documentNumber`）、滑动均值或前向/线性填充（`$locf` / `$linearFill`）时，使用 `$setWindowFields`。**注意：`$setWindowFields` 不保证最终文档输出顺序，展示前必须在下游显式追加 `$sort`**（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects#window-topn)）：

```javascript
// 1. $group + $topN：求 2010 年以来每年评分最高的前 3 部电影
db.movies.aggregate([
  { $match: { year: { $gte: 2010 }, 'imdb.rating': { $type: 'number' } } },
  {
    $group: {
      _id: '$year',
      topMovies: {
        $topN: {
          n: 3,
          sortBy: { 'imdb.rating': -1, 'imdb.votes': -1 },
          output: { title: '$title', rating: '$imdb.rating', votes: '$imdb.votes' }
        }
      }
    }
  },
  { $sort: { _id: -1 } }
]);

// 2. $setWindowFields：计算近 5 年滑动平均产量，并用 $locf 前向填充空缺指标，最后显式 $sort 保序
db.movies.aggregate([
  { $match: { year: { $type: 'number', $gte: 2000, $lte: 2015 } } },
  { $group: { _id: '$year', movieCount: { $sum: 1 }, peakRating: { $max: '$imdb.rating' } } },
  {
    $setWindowFields: {
      sortBy: { _id: 1 },
      output: {
        movingAvg5Y: {
          $avg: '$movieCount',
          window: { range: [-4, 0] }
        },
        filledPeakRating: { $locf: '$peakRating' }
      }
    }
  },
  { $sort: { _id: 1 } }
]);
```
