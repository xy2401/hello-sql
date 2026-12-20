# Hello SQL

> **SQL 与数据库手册**

`hello-sql` 是一个用 VitePress 构建的静态学习站。可以在浏览器中学习 SQL、运行查询、查看采集结果，也可以按业务需求比较数据库。

## 核心特色

- **[数据库手册](docs/products/index.md)** 按 13 个分类收录 37 个入口。「浏览器存储」中的 [IndexedDB](docs/products/indexeddb/index.md) 与 [\*-WASM](docs/products/wasm/index.md) 各有独立目录和侧栏。
- **4 种 WASM 浏览器实验**：SQLite、PostgreSQL（PGlite）、DuckDB、SurrealDB 直接在浏览器 Worker 中运行，无需安装、无需后端。
- **SQL 课程与练习**覆盖 20 节 [SQL 教程](docs/reference/learn/index.md)、100 道 [电商练习](docs/reference/exercises/index.md) 与 [订单对账项目](docs/reference/projects/index.md)。SQLite 在新建的内存库中分别核对样例和扩展数据。
- **数据库原理与对照**包括 [JOIN、B+ 树与双会话图解](docs/reference/internals/index.md)、[三种引擎实测](docs/matrix/compare.md)、[查询案例库](docs/reference/examples/index.md) 和 [选型助手](docs/reference/selection/index.md)。
- **纯静态无后端**：文档站由 VitePress 构建，所有实验代码只在浏览器本地执行。

## 目录结构

```text
hello-sql/
├── docs/                   # VitePress 文档站（唯一文档入口）
│   ├── index.md            # 首页与可运行的第一条 SQL
│   ├── products/           # 数据库手册与 WebAssembly 引擎专题
│   ├── playground/         # 浏览器内交互实验（四种 WASM 引擎与原生 IndexedDB）
│   ├── matrix/             # 横向对照与三引擎实验
│   ├── reference/          # 参考资料
│   │   ├── learn/          # SQL 教程
│   │   ├── exercises/      # 练习题与浏览器内判题
│   │   ├── examples/       # 从 docs/public/sample-data 生成的案例索引
│   │   ├── internals/      # 数据库原理图解
│   │   ├── datasets/       # 电商数据字典及其他可运行场景
│   │   ├── projects/       # 电商综合实战
│   │   ├── selection/      # 按用途和部署方式筛选候选产品
│   │   ├── browser/        # 浏览器数据层
│   │   └── surrealdb.md    # SurrealDB 记录与关联
│   └── public/             # 静态资源（含 WASM 分片）
├── scripts/                # check-content.js 内容静态检查
├── tests/                  # unit（vitest）+ e2e（playwright）测试
├── vitest.config.ts        # 单测配置
├── playwright.config.ts    # e2e 配置
└── tsconfig.json
```

## 快速开始

```bash
npm install
npm run docs:dev      # 本地打开文档站
npm run check         # 内容检查 + typecheck + vitest + docs:build
```

## 产品手册与实测范围

`recordedDatabases` 注册了 22 款产品，记录 190 个案例的采集状态和各自的验证范围。另有 14 款产品提供手册示例，覆盖安装、连接、核心知识、业务示例及版本演进。

- [分析与分布式 SQL](docs/matrix/architecture.md) 包含 Apache Doris、StarRocks、OceanBase、YugabyteDB。
- [向量检索与过滤](docs/matrix/vector.md) 对照 Milvus、Qdrant 的示例。同一组输入由本地 TypeScript 计算余弦分数，不启动服务。
- [向量能力与版本](docs/matrix/vector-support.md) 横向覆盖 26 款产品，保留各产品原有分类。[电影检索实测](docs/matrix/vector-benchmark.md)读取 25 款数据库独立保存的检索记录，10 款另有逐次耗时。MySQL 8.4 和 SQL Server 2022 单列为普通 SQL 精算，ScyllaDB 尚无电影实测。实测数据与上述 190 个常规案例分开统计。
- Java 与嵌入式产品包括 H2、HSQLDB、Firebird、RocksDB、LevelDB。其他手册包括 Apache HBase、Apache IoTDB 与 SurrealDB。

手册示例的结构化资料在 [产品数据目录](docs/.vitepress/theme/data/additions/)，供产品导航、版本时间线、选型助手、案例搜索和连接串矩阵使用。未采集的示例只提供输入与可推导的预期结果。图标均为本地资源，来源见[数据库图标说明](docs/public/logos/databases/README.md)。

## 复核向量程序

用 [Hello Docker 的数据准备工具](https://github.com/xy2401/hello-docker/blob/main/docs/support/vectors.md)生成本地输入后，在 WSL 设置 `HELLO_DOCKER_HOME`，从本仓库用 `npm run collect:vectors -- qdrant milvus` 按数据库选择。只使用已缓存镜像。记录位置、运行条件与检索 SQL 见各产品的向量专题。独立核验可用 `npm test -- tests/unit/vectorEvidence.test.ts`。

## 维护课程和题目

- 在 `docs/.vitepress/theme/data/lessonExamples.ts` 为课程添加稳定 ID、标题和 SQL。页面由 `SqlLesson` 加载同一份 SQL，工作台只接受本地注册的 `?example=<id>`，手动运行。临时表应在脚本末尾清理。
- 练习由 `docs/.vitepress/theme/data/exercise*.ts` 定义，样例与扩展数据来自 [ecommerce.ts](docs/.vitepress/theme/data/ecommerce.ts)。题号仅用于展示。更换题目 ID 会影响进度和 `/reference/exercises/?id=<id>` 链接。查询题按列名、顺序要求和结果值核对，写入题仅开放指定表，按写入后整表判定。
- 新增数据集时用实际数据检查预期值，尤其是边界、并列、空值及重复行。演示脚本和练习不共用持久数据库。练习进度、查询历史与收藏保存在当前浏览器的站点存储中。
- `docs/reference/examples/catalog.data.ts` 在开发和构建时从现有 JSON 提取搜索信息。结果和计划仍从原产品页读取。保留未采集项及状态。
- 在 [sampleSyntax.json](docs/.vitepress/theme/data/sampleSyntax.json) 按数据集 ID、案例 ID 维护每个案例的语法链接和显示名称。目标使用站内路径和章节锚点。新增、删除或调整案例时，一起核对相应章节，运行 `npm run check:content`。
- 案例页用 `?example=<id>` 分享表格，追加 `&view=json` 分享 JSON，有执行计划的案例还可用 `&view=plan`。切换案例或结果视图后可直接复制地址栏链接。

在模块根目录运行针对教学内容的验证：

```bash
npm run check:content
npm test -- tests/unit/lessons.test.ts tests/unit/exerciseJudge.test.ts tests/unit/scenarios.test.ts tests/unit/learningNavigation.test.ts tests/unit/workbenchExecution.test.ts
```

## 部署

仓库根目录的 [wrangler.jsonc](wrangler.jsonc) 声明了构建命令和静态资源目录。Wrangler 在部署阶段执行 `npm run docs:build`，随后发布 `docs/.vitepress/dist`；页面使用静态 HTML 路由和 VitePress 的 404 页面。

在 Cloudflare Workers 中导入本仓库，Worker 名称使用 `hello-sql`（与配置中的 `name` 一致），根目录使用仓库根目录，**构建命令留空**，部署命令保留默认的 `npx wrangler deploy`。构建环境使用 Node.js 22.16+，站点默认部署到域名根路径 `/`，无需设置 `DOCS_BASE`。

构建命令由 Wrangler 执行，不依赖控制台自动填充构建命令字段。配置方式见 [Wrangler 自定义构建](https://developers.cloudflare.com/workers/wrangler/custom-builds/)和 [Workers 静态站点路由](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)。

构建继续通过 VitePress 插件把大型 DuckDB WASM 拆分为同域静态分片，运行时在数据库 Worker 内合并，不依赖第三方 CDN。

## Live 运行边界

- 所有数据库代码只在浏览器本地 Worker 中执行。
- 默认工作区为临时数据，持久化需要用户主动开启。
- 不连接远程数据库，也不收集或保存数据库凭证。
- SQLite 使用 OPFS，PGlite 与 SurrealDB 使用 IndexedDB；不支持时会降级到内存模式。

## 示例查询与结果组件

[MongoDB 示例数据操作](docs/products/mongodb/sample-data-ops.md)使用 `SampleDataWorkbench` 展示 Docker 准备的 MFlix 查询和真实采集结果。SQL 项目内保存一份独立快照，构建和页面加载都不读取相邻仓库。

在 hello-sql 仓库根目录手动刷新数据，参数指向已准备好的案例目录：

```powershell
npm run sync:mongodb-samples -- D:/path/to/hello-docker/compose/mongo-samples
```

导入脚本核对输入、已有结果、运行脚本与来源哈希，生成 `docs/public/sample-data/mongodb.json` 并保留 Apache-2.0 许可。历史采集记录不被修改；跳过的案例保留状态，不生成结果。

组件入口是 `docs/.vitepress/theme/components/SampleDataWorkbench.vue`，通过 `dataset-url` 传入本站 JSON 地址。其他数据库可按 `docs/.vitepress/theme/data/sampleData.ts` 的 `SampleDataset` 协议提供数据：

- `language` 支持 `javascript`、`sql`、`json`、`cql`、`redis`、`cypher` 和 `flux`，对应[示例数据格式](docs/.vitepress/theme/data/sampleData.ts)。
- `examples` 为每项提供 `id`、`title`、`category`、`query`、`notes` 和采集 `status`。
- `passed` 项包含 `result`，支持文档、数组、字符串、数字和 `null`；其他状态不包含成功结果。
- `source` 保存来源地址、引擎和采集时间，SQL 及其他适配器可独立生成同一格式。

## 容器命令与完整文件数据

MongoDB 的[容器内命令](docs/products/mongodb/docker-commands.md)和[命令示例与结果](docs/products/mongodb/docker-command-ops.md)使用 Ubuntu 26.04 与 MongoDB 9.0.4 的采集记录。MongoDB 7/8 的历史证据和 MFlix 样例各自保留原版本。

本仓库维护 [MongoDB 采集配方和操作说明](support/capture/mongodb/README.md)。Hello Docker 提供公共 Ubuntu 基线和采集工具。站点构建直接读取[本地展示包](docs/public/docker-data/mongodb/)，具体版本和执行状态见[采集版本目录](docs/public/docker-data/mongodb/versions.json)。

## License

Released under the MIT License.
