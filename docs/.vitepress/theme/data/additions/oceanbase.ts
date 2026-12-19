import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'oceanbase', name: 'OceanBase', family: '分布式 SQL · 多租户', license: '社区版 MulanPubL 2.0',
    positioning: '一个集群可以承载多个租户。本文以社区版 MySQL 模式为例，学习订单事务、数据分区和业务资源隔离。',
    model: '租户组织数据库和账号。表可进一步分区，由 OBServer 节点承载数据和计算。',
    query: 'MySQL 模式 SQL；通过 OBClient 或兼容驱动访问。本文不套用企业版 Oracle 模式语法。',
    transactions: ['在同一事务内检查条件并更新', '跨分区事务可能需要额外协调', '超时后通过业务键确认提交状态'],
    indexes: ['局部索引与表分区关联', '全局索引可服务跨分区检索', '复合索引要结合租户内的查询模式评估'],
    scaling: ['按业务键或时间设计分区', '多副本提供故障恢复基础', '按热点和资源使用情况调整租户配置'],
    deployment: ['OBServer 提供存储和 SQL 服务', 'ODP 可按集群和租户路由连接', 'OBD 负责部署与运维编排'],
    useCases: ['订单与库存事务', '多业务租户资源隔离', '需要分区扩展的关系型业务'],
    limitations: ['MySQL 方言迁移仍需回归', '跨节点事务受网络往返影响', '单节点演示不能验证可用区故障恢复'],
    recommendation: '先验证驱动、表定义和关键事务能否迁移，再按租户测量跨分区开销、资源隔离与故障切换。',
  },
  guide: {
    intro: '相同账号名在不同租户中可以拥有不同的权限。定位一次下单失败，先核对接入路径和事务边界。',
    goals: ['辨别代理连接和节点直连', '避免在系统租户中建业务表', '用受影响行数判断条件扣减结果'],
    concepts: [
      { title: '连接指向谁', summary: '节点、集群、租户和数据库分别回答不同问题。', points: ['区分 2881 与 2883', '确认账号所在租户', '在会话中核对兼容模式和数据库'] },
      { title: '库存扣减', summary: '用一条带库存条件的 UPDATE 表达允许发生的状态变更。', points: ['限定仓库与商品', '检查受影响行数', '重复请求使用唯一业务键识别'] },
      { title: '分区与查询', summary: '按仓库分区有利于单仓操作，按商品跨仓查询则可能访问多个分区。', points: ['列出高频等值条件', '比较局部和全局索引维护成本', '核对计划实际覆盖的分区'] },
    ],
    versionModel: '以社区版 4.3 系列为基线，补丁信息和兼容性按 CE 发布记录核对。',
    versions: [
      { line: 'OceanBase 4.3.5', changes: ['扩展行存与列存在线转换', '改进优化器行数估计'], impact: '对照索引、行数估计和资源峰值，单独验证存储转换。' },
      { line: 'OceanBase 4.3.3', changes: ['加入向量类型与向量索引', '提供列存副本'], impact: '在业务查询与分析并行时验证资源水位和副本访问。' },
      { line: 'OceanBase 4.3.0', changes: ['引入列存能力', '加强分析查询处理'], impact: '按点查、范围扫描和聚合的占比选择存储布局。' },
    ],
    officialReleaseNotes: 'https://docs.oceanbase.com/release/oceanbase-database-community-4.3.5',
    upgradeFocus: ['区分社区版与企业版', '核对部署工具与代理的兼容组合', '回放跨分区订单和重试场景'],
  },
  connection: {
    id: 'oceanbase', group: '分析与分布式', kind: 'JDBC', protocol: 'MySQL 模式 · OBServer / ODP', defaultPort: '2881 / 2883',
    example: 'jdbc:mysql://ob.example:2881/shop', namespace: '驱动用户名另填 analyst@retail，shop 是该租户内的数据库',
    tls: '分别核对代理和节点的证书配置', note: '直连使用用户@租户。经 ODP 接入时按代理配置提供集群名，注意用户名中的 # 不宜直接写入 URL。',
    docs: 'https://docs.oceanbase.com/oceanbase-database/V4.3.5-connect-oceanbase-tenant-using-obclient-mysql-compatible-mode',
  },
  release: { slug: 'oceanbase-4.3.5', title: 'OceanBase 4.3.5' },
  source: 'https://docs.oceanbase.com/oceanbase-database/V4.3.5-quick-start-oceanbase-community-edition',
  keywords: ['多租户', '库存扣减', '事务回滚'],
} satisfies ProductAddition;
