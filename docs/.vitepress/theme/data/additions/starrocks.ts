import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'starrocks', name: 'StarRocks', family: '分析型 · 实时数仓', license: 'Apache 2.0',
    positioning: '面向实时分析的列式数据库，适合维度频繁变化、需要把最新状态与历史事实表关联查询的业务。',
    model: '主键表对相同键做更新，明细表保存每条记录。分区和分桶决定数据组织方式。',
    query: 'MySQL 协议与 StarRocks SQL；支持多表 JOIN、窗口函数、异步物化视图和外部 Catalog。',
    transactions: ['批量导入关注事务发布与可见性', '主键表覆盖同键记录', '乱序变更需明确版本比较条件'],
    indexes: ['主键索引用于定位旧版本', '排序键决定前缀过滤效果', '利用物化视图减少重复聚合'],
    scaling: ['检查分桶在节点间是否均匀', '存算一体可以扩展 BE', '存算分离可以独立扩展 CN'],
    deployment: ['FE 接收连接并生成执行计划', '存算一体使用 BE 本地存储', '存算分离由 CN 访问共享存储'],
    useCases: ['实时商品库存快照', '多维经营报表', '数据湖交互式分析'],
    limitations: ['主键索引和更新有额外成本', '共享存储读取受缓存命中率影响', '并发导入与查询需要资源预算'],
    recommendation: '将当天变更流与高峰报表一起回放，按主键更新代价、关联延迟和报表新鲜度评估部署方式。',
  },
  guide: {
    intro: '商品库存看板要显示当前数量，同时保留变更来源。两种需求往往对应两张不同的表。',
    goals: ['区分主键快照与事件流水', '解释分桶对连接的影响', '验证物化视图的时效性'],
    concepts: [
      { title: '主键快照', summary: '同一仓库的同一商品使用相同主键，后续全行写入替换原状态。', points: ['把仓库号纳入主键', '区分整行替换和部分更新', '乱序到达时采用业务版本判断'] },
      { title: '分布式关联', summary: '连接两张大表时，数据搬运可能比计算更贵。', points: ['记录两侧过滤后规模', '检查广播与哈希重分布', '共置设计还需匹配桶与副本布局'] },
      { title: '物化结果', summary: '预计算只在数据及时刷新、查询能够改写时才有价值。', points: ['定义允许的延迟窗口', '检查最近一次刷新任务', '用 EXPLAIN 确认实际访问对象'] },
    ],
    versionModel: '以 3.x 中三个次版本为例，分别核对运行环境、连接能力和网络设置。',
    versions: [
      { line: 'StarRocks 3.5', changes: ['要求 JDK 17 或更高版本', '存算分离集群支持生成列'], impact: '在升级 FE 前检查旧 JVM 参数，重新验证主键表写入。' },
      { line: 'StarRocks 3.4', changes: ['增强 MySQL 协议连接的 SSL 支持', '部分补丁因共享数据集群问题被撤回'], impact: '选择具体补丁时检查撤回说明并测试证书链。' },
      { line: 'StarRocks 3.3', changes: ['增加 IPv6 部署支持', '支持内部表列重命名'], impact: '核对地址选择和依赖旧列名的外部任务。' },
    ],
    officialReleaseNotes: 'https://docs.starrocks.io/docs/3.5/release_notes/release-3.5/',
    upgradeFocus: ['检查 JAVA_HOME 和 JAVA_OPTS', '核对存算模式与最低回退版本', '回放变更流并检查查询计划'],
  },
  connection: {
    id: 'starrocks', group: '分析与分布式', kind: 'JDBC', protocol: 'MySQL 协议 · FE', defaultPort: '9030',
    example: 'jdbc:mysql://starrocks.example:9030/retail', namespace: '数据库属于当前 Catalog',
    tls: '按 FE 版本启用 SSL 并校验服务端身份', note: '先通过 current_version() 确认服务端，避免把协议兼容版本当成产品版本。',
    docs: 'https://docs.starrocks.io/docs/deployment/deploy_manually/',
  },
  release: { slug: 'starrocks-3.5', title: 'StarRocks 3.5' },
  source: 'https://docs.starrocks.io/docs/introduction/Architecture/',
  keywords: ['主键表', '库存快照', 'UPSERT'],
} satisfies ProductAddition;
