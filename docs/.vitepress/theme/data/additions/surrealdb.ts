import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'surrealdb', name: 'SurrealDB', family: '多模型 · 文档与图', license: '核心 BSL 1.1，依组件和版本核对',
    positioning: '把课程放在一条记录里，以记录标识引用讲师。报名表能沿链接读取课程标题，也能把带属性的关系建模为边。',
    model: '命名空间包含数据库。数据库中保存记录、链接、嵌套值和关系边，表可以声明字段约束。',
    query: 'SurrealQL；通过 SELECT、记录链接、RELATE 和事务语句读写数据。',
    transactions: ['用 BEGIN 与 COMMIT 组合多条写入', '用 CANCEL 放弃本次事务', '重试时确认记录 ID 和重复边的处理方式'],
    indexes: ['记录 ID 可直接定位对象', '为业务唯一键建立唯一索引', '通过 EXPLAIN 检查过滤路径'],
    scaling: ['区分内存、嵌入式和服务端部署', '存储后端决定持久化和集群能力', '跨记录读取要关注关联的数量'],
    deployment: ['浏览器内 WASM 与 IndexedDB', '命令行内存会话', '独立服务通过 HTTP 或 WebSocket 访问'],
    useCases: ['课程与报名关系', '包含嵌套字段的文档', '需要关联查询的本地原型'],
    limitations: ['SurrealQL 有独立的类型和写入语义', '浏览器示例无法验证服务端权限与集群', '跨版本迁移要检查语法和 SDK 返回结构'],
    recommendation: '先画出需要独立更新的记录和必须携带属性的关系，再比较内嵌文档、记录链接和关系边三种方案的读取成本。',
    liveEngine: 'surrealdb',
  },
  guide: {
    intro: '一条报名记录连接学生与课程。修改课程标题后，查询是应该显示新标题，还是报名时的快照？',
    goals: ['区分记录标识与同名字符串', '决定字段是内嵌、链接还是独立关系', '核对命名空间和工作区的生命周期'],
    concepts: [
      { title: '记录标识', summary: 'course:sql 包含表名和键。', points: ['对照记录 ID 与文本值', '使用业务稳定的键', '写入后按 ID 核对'] },
      { title: '关联的三个层次', summary: '历史快照可以内嵌，实时资料可引用记录，含属性的关系可独立保存。', points: ['挑选变化频繁的字段', '验证一对多读取的结果形状', '明确关系删除后的处理方式'] },
      { title: '运行上下文', summary: '会话选定命名空间与数据库，临时工作区另有自己的生命周期。', points: ['用 INFO FOR DB 检查表', '分开验证临时与持久模式', '服务端访问需额外核对认证级别'] },
    ],
    versionModel: '以查询规划与 UPSERT 行为为线索。浏览器 SDK、WASM 包和服务端分别标记版本。',
    versions: [
      { line: 'SurrealDB 3.0.0', changes: ['引入新的流式执行规划器', '提供 2.x 迁移诊断指南'], impact: '迁移前后分别比较查询输出和执行计划。' },
      { line: 'SurrealDB 2.0.5', changes: ['调整 UPSERT 的插入与更新顺序'], impact: '测试已有键、新键和无目标 ID 的写入。' },
      { line: 'SurrealDB 2.0.0', changes: ['认证级别显式配置', '调整默认监听地址'], impact: '检查旧客户端的会话参数和监听范围。' },
    ],
    officialReleaseNotes: 'https://surrealdb.com/releases',
    upgradeFocus: ['验证导出与导入路径', '回归记录标识与 UPSERT 行为', '分别核对客户端与服务端版本'],
  },
  connection: {
    id: 'surrealdb', group: 'NoSQL', kind: 'URI', protocol: 'WebSocket / HTTP', defaultPort: '8000',
    example: 'ws://127.0.0.1:8000', namespace: 'namespace → database → table → record',
    tls: '远程服务检查 wss 或 https 和证书', note: '示例是本机服务地址。浏览器演示走嵌入式引擎，不访问此地址。',
    docs: 'https://surrealdb.com/docs/reference/cli/db/commands/sql',
  },
  source: 'https://surrealdb.com/docs', keywords: ['SurrealQL', '记录链接', '图关系'],
  release: { slug: 'surrealdb-3.0.0', title: 'SurrealDB 3.0.0' },
} satisfies ProductAddition;
