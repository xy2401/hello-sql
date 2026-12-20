# 常用查询（MQL）

MongoDB Query Language（MQL）使用 BSON/JSON 结构表达过滤条件与字段投影。本页聚焦单集合**只读查询（R）**的 6 类高频模式；新增、局部更新、Upsert 与删除见 [新增、更新与删除](./writes)，多阶段统计见 [聚合管道、分桶与窗口](./analytics)。

## 1. 筛选、投影与空值语义 {#filter}

### 等值、内嵌点路径与字段投影

访问嵌套子文档字段时使用**加引号的点路径**（如 `'address.zipcode'`）。投影（Projection）默认返回 `_id`，普通字段不可在同一投影中混用包含（`1`）和排除（`0`），仅 `_id: 0` 例外：

```javascript
// 筛选 2000 年电影，仅返回标题、年份与内嵌的 IMDb 评分，隐藏 _id
db.movies.find(
  { year: 2000, 'imdb.rating': { $gte: 7.5 } },
  { _id: 0, title: 1, year: 1, 'imdb.rating': 1 }
).limit(10);
```

当查询所需的过滤字段、排序字段与投影字段全部包含在同一个复合索引中，且显式声明 `_id: 0`（或索引本身包含 `_id`）时，MongoDB 可走**覆盖查询（`PROJECTION_COVERED`）**，做到 `totalDocsExamined: 0`。

### 空值与字段缺失的四种写法

动态 Schema 下必须严格区分“字段值为 `null`”与“文档根本没有该字段”（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：

- **`{ rated: null }`**：同时命中值为 `null` **和**缺少 `rated` 字段的文档。
- **`{ rated: { $type: 10 } }`（或 `'null'`）**：仅命中值为 `null` 的文档，不命中缺失字段。
- **`{ rated: { $exists: false } }`**：仅命中缺少 `rated` 字段的文档。
- **`{ rated: { $exists: true, $ne: null } }`**：仅命中存在且非空的文档。
- **排序与大小写语义**：MongoDB 按固定 BSON 类型优先级排序（`null` 与缺失字段同序且排在数值、字符串、对象之前）；默认字符串比较区分大小写，若需不区分大小写索引，建索引与发查询时必须指定相同的 `collation: { locale: 'en', strength: 2 }`。
- **聚合表达式内的缺失判定**：`$exists` 属于查询操作符，**不能写在 `$expr`、`$cond` 或 `$project` 聚合表达式内部**；在聚合表达式中判断字段缺失必须写 `{ $eq: [{ $type: '$rated' }, 'missing'] }`。

### 估算集合大小与字段去重 {#counts}

导入 MFlix 后，先用 `db.movies.estimatedDocumentCount()` 查看[集合规模估算](../sample-data-ops?example=00-movie-count)。再用 `db.movies.distinct('genres')` 查看[去重后的电影类别](../sample-data-ops?example=02-distinct-genres)。前者返回一个数量，后者返回一个数组。电影可以有多个类别，两项结果的计数口径不同。

---

## 2. 比较、逻辑与表达式操作符 {#operators}

常用比较操作符包括 `$eq`、`$ne`、`$gt`、`$gte`、`$lt`、`$lte`、`$in`、`$nin`；逻辑组合包括 `$and`、`$or`、`$nor`。同一字段存在多个约束时可直接合并到同一子对象中：

```javascript
// 同一字段范围与集合过滤
db.movies.find({
  year: { $gte: 2010, $lt: 2020 },
  rated: { $in: ['PG', 'PG-13'] }
});

// $or 组合（若希望利用索引合并，建议每个分支都有对应索引前缀）
db.movies.find({
  $or: [
    { 'imdb.rating': { $gte: 8.5 } },
    { 'awards.wins': { $gte: 20 } }
  ]
});
```

当需要比较**同一文档内的两个字段**或使用聚合表达式过滤时，使用 `$expr`：

```javascript
// 筛选烂番茄观众分高于媒体分的电影
db.movies.find({
  $expr: { $gt: ['$tomatoes.viewer.rating', '$tomatoes.critic.rating'] }
}).limit(10);
```

---

## 3. 排序与游标分页 {#pagination}

- **稳定排序**：非唯一排序键（如 `year`、`imdb.rating`）可能存在并列值，翻页时务必在 `sort()` 末尾补上唯一键 `_id`（如 `{ 'imdb.rating': -1, _id: -1 }`），防止跨页重复或漏行。
- **复合索引顺序（ESR 原则）**：按 **Equality（等值） → Sort（排序） → Range（范围）** 组织复合索引键顺序，尽量消除内存 `SORT` 阶段。
- **浅翻页 vs 游标翻页（Keyset Pagination）**：`skip(N)` 在大页码下仍需扫描前 `N` 个索引项；深翻页或无限滚动列表应改用上一页最后一条记录的排序键做 `$or` 双分支游标过滤。在配套复合索引下，优化器会将双分支编译为有序归并的 **`SORT_MERGE`** 计划而无需阻塞式排序（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：

```javascript
// 浅翻页（仅适合前几页管理后台列表）
db.movies.find({ genres: 'Drama', year: 2000 })
  .sort({ title: 1, _id: 1 })
  .skip(0)
  .limit(20);

// 游标翻页：承接上一页末尾记录 (lastRating = 8.2, lastId = ObjectId('573a1390f29313caabcd446f'))
// 配套复合索引：{ year: 1, 'imdb.rating': -1, _id: -1 }（执行计划走双 IXSCAN + SORT_MERGE）
db.movies.find({
  year: 2000,
  $or: [
    { 'imdb.rating': { $lt: 8.2 } },
    { 'imdb.rating': 8.2, _id: { $lt: ObjectId('573a1390f29313caabcd446f') } }
  ]
}).sort({ 'imdb.rating': -1, _id: -1 }).limit(20);
```

---

## 4. 数组与嵌套对象查询 {#arrays}

MongoDB 会为数组字段自动维护多键索引（Multikey Index），但建模与查询必须遵守两条铁律（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）：

1. **多条件约束同一元素必须用 `$elemMatch`**：直接并列点路径会让不同数组元素分别满足条件而产生跨元素错配。
2. **多键复合索引限制**：同一个复合索引中**最多只能包含 1 个数组字段**（同时插入两个数组列的值会直接报 `Cannot index parallel arrays`），且多键索引**不能作为分片键（Shard Key）**。

```javascript
// 1. 单值包含：genres 数组中包含 'Sci-Fi'（若写 { genres: ['Sci-Fi'] } 则变成数组完全相等！）
db.movies.find({ genres: 'Sci-Fi' });

// 2. 同时包含多个元素（顺序无关）：$all
db.movies.find({ genres: { $all: ['Sci-Fi', 'Adventure'] } });

// 3. 命中任一候选元素：$in；匹配固定数组长度：$size（注意 $size 不能直接利用索引范围）
db.movies.find({ genres: { $in: ['Documentary', 'Biography'] }, cast: { $size: 4 } });

// 4. 同一数组元素同时满足多个条件：必须用 $elemMatch
// 若拆写成 { 'grades.grade': 'A', 'grades.score': { $lte: 10 } }，不同元素分别满足也会被误匹配
db.restaurants.find({
  grades: { $elemMatch: { grade: 'A', score: { $lte: 10 } } }
});

// 5. 投影中仅返回第一个满足条件的数组元素
db.restaurants.find(
  { borough: 'Manhattan', 'grades.grade': 'A' },
  { name: 1, grades: { $elemMatch: { grade: 'A', score: { $lte: 10 } } } }
).limit(5);
```

---

## 5. 正则与全文检索 {#text}

- **正则表达式 `$regex`**：**`$regex` 完全不感知集合或索引的 Collation**；仅**区分大小写且锚定开头**的前缀模式（如 `/^Star/`）可高效扫描 B-Tree 索引区间，大小写不敏感（`/drama/i`）或前导通配模式会扫描全部索引键或全表。用户输入拼入正则前必须做字面量转义。
- **传统文本索引 `$text` vs 官方主推 `$search`**：传统 `$text` 每集合最多建 1 个且不支持细粒度中文分词（实测见 [示例数据操作 `11-text-search`](../sample-data-ops?example=11-text-search)）；复杂多语种全文、模糊纠错、高亮与分面检索，官方主推基于 Apache Lucene 的 **`$search`（MongoDB Search）**，目前已同时支持 Atlas 与自托管部署（跨库检索选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）：

```javascript
// 创建传统多字段文本索引（可配置 weights 指定字段权重）
db.movies.createIndex(
  { title: 'text', plot: 'text', fullplot: 'text' },
  { name: 'movies_text_idx', weights: { title: 5, plot: 2, fullplot: 1 } }
);

// 执行分词检索，包含关键词且排除指定词（-horror），按相关性得分降序排列
db.movies.find(
  { $text: { $search: 'spaceship orbit -horror' } },
  { title: 1, year: 1, score: { $meta: 'textScore' } }
).sort({ score: { $meta: 'textScore' } }).limit(10);
```

### 向量检索与按 ID 补全 {#vector}

[案例 16](../sample-data-ops?example=16-vector-search) 的 `queryVector` 可以直接取自电影样本。先在已支持 Vector Search 的部署上为 `sample_mflix.embedded_movies` 创建 `vector_index`，将 `plot_embedding_voyage_3_large` 设为 2048 维、相似度为 `cosine` 的向量字段。等待索引就绪后，在 mongosh 中执行下列查询。

```javascript
const movies = db.getSiblingDB('sample_mflix').embedded_movies;
const seed = movies.findOne({ _id: ObjectId('573a139bf29313caabcf3d23') });
const path = 'plot_embedding_voyage_3_large';
const queryVector = Array.from(seed[path].toFloat32Array());
if (queryVector.length !== 2048 || !queryVector.every(Number.isFinite)) {
  throw new Error('向量不符合本次索引的要求');
}
movies.aggregate([
  { $vectorSearch: { index: 'vector_index', path, queryVector, numCandidates: 100, limit: 5 } },
  { $project: { title: 1, year: 1, score: { $meta: 'vectorSearchScore' } } }
]).toArray();
```

这段代码在原管道的投影中增加了片名和年份。用电影本身做检索条件，通常能找到它自己。要推荐其他电影，可以多取候选，再用 `$match` 排除种子 ID，并处理重复记录。对照[精确检索与全量复算](../sample-data-ops#search-capture)。

官方资料见 [MFlix 向量字段](https://www.mongodb.com/docs/manual/sample-data/sample-mflix/)、[向量索引与相似度](https://www.mongodb.com/docs/vector-search/indexes/vector-search-type/)和 [ANN、ENN 查询](https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/)。

[按 ID 补全电影](../sample-data-ops?example=17-vector-hydration) 使用预先选定的三个 ID。管道先用 `$match` 和 `$in` 找出文档，再用 `$project` 提取片名等字段。这里采集到的是补全结果，不能用它判断向量检索的召回率或排名。

---

## 6. 时间范围查询 {#time-range}

时间过滤建议统一采用 BSON `Date`（在 `mongosh` 中用 `ISODate(...)` 或 `new Date(...)` 构造）并遵循**左闭右开** `[start, end)` 约定，既不漏掉当日最后一毫秒，也便于跨天/跨月拼接：

```javascript
// 查询东八区 2015-08-01 全天的评论（对应 UTC 2015-07-31T16:00:00Z 至 2015-08-01T16:00:00Z）
db.comments.find({
  date: {
    $gte: ISODate('2015-08-01T00:00:00+08:00'),
    $lt: ISODate('2015-08-02T00:00:00+08:00')
  }
}).sort({ date: -1 }).limit(20);
```

::: tip `ObjectId` 时间前缀范围技巧
在历史集合缺少独立创建时间索引的排查场景下，可利用默认 `ObjectId` 前 4 字节存储的 Unix 秒级时间戳构造 `_id` 范围边界做近似过滤：
```javascript
const startId = ObjectId.createFromTime(Math.floor(ISODate('2015-08-01T00:00:00Z').getTime() / 1000));
const endId = ObjectId.createFromTime(Math.floor(ISODate('2015-08-02T00:00:00Z').getTime() / 1000));
db.comments.find({ _id: { $gte: startId, $lt: endId } });
```
注意：`ObjectId` 仅精确到秒且反映客户端/驱动生成 ID 的时刻，常规业务查询与时间报表仍应维护显式的 `created_at: Date` 字段及索引（按日/按时区聚合见 [聚合管道 `$dateTrunc`](./analytics#daily)）。
:::
