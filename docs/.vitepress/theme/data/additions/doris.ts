import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'doris', name: 'Apache Doris', family: '分析型 · MPP 列存', license: 'Apache 2.0',
    positioning: '适合明细事件持续写入、分析人员需要在同一份数据上反复筛选和汇总的场景。',
    model: '表按分区和桶拆为 Tablet。明细表保留事件，聚合表预先合并指标，主键模型保存同键的当前值。',
    query: 'MySQL 协议与 Doris SQL；支持窗口函数、物化视图、外部 Catalog 和半结构化字段。',
    transactions: ['按导入批次检查提交与可见状态', '用导入标签识别重复批次', '明细表的排序键不约束唯一性'],
    indexes: ['排序键前缀影响数据跳过', '倒排索引可缩小文本和属性过滤范围', '异步物化视图需检查刷新水位和查询改写'],
    scaling: ['按时间分区控制扫描和保留范围', '哈希分桶要关注热门键', '存算分离模式可使用多个计算组'],
    deployment: ['FE 处理元数据、会话和规划', '存算一体由 BE 保存 Tablet 并执行计算', '存算分离还需要共享存储与元数据服务'],
    useCases: ['运营看板', '行为事件明细分析', '日志与半结构化检索'],
    limitations: ['小批高频写入会增加后台合并压力', '节点倾斜可能主导查询耗时', '单副本示例无法验证容灾'],
    recommendation: '先用典型日期范围、热点商家和迟到事件测试查询延迟与数据可见性，再决定表模型和分桶方案。',
  },
  guide: {
    intro: '一天的销售明细要兼顾原始凭证与聚合指标。建表时先决定同一个键再来一行应该发生什么。',
    goals: ['区分三种表模型', '解释分区与分桶怎么影响扫描', '按算子定位慢查询'],
    concepts: [
      { title: '重复记录的含义', summary: '同一个订单的两次上报可能是两个事件，也可能是一次重试。', points: ['原始日志可保留两行', '累加指标要防重放', '更新订单状态需确定新旧顺序'] },
      { title: '数据放到哪里', summary: '时间分区用于裁剪区间，桶把一个分区内的行分散开。', points: ['按保留周期定分区粒度', '检查分桶列的基数', '用热点样本验证最慢 Tablet'] },
      { title: '一次汇总如何完成', summary: 'FE 产生分布式计划，执行节点读取列并交换中间结果。', points: ['看扫描分区和投影列', '判断过滤是否提前执行', '对照交换前后行数和耗时'] },
    ],
    versionModel: '按查询规划、数据表达和集群部署三个变化选取版本。补丁选择还要结合当前升级路径。',
    versions: [
      { line: 'Apache Doris 3.0', changes: ['增加存算分离部署方案', '扩展异步物化视图的透明改写'], impact: '拆分计算和存储前先演练冷缓存读与元数据恢复。' },
      { line: 'Apache Doris 2.1', changes: ['引入 VARIANT 类型', '加强半结构化数据分析'], impact: '用字段类型不一致的 JSON 数据测试提取与聚合。' },
      { line: 'Apache Doris 2.0', changes: ['引入新一代查询优化器 Nereids', '增强倒排索引能力'], impact: '对比历史 SQL 的连接顺序、扫描行数和过滤条件。' },
    ],
    officialReleaseNotes: 'https://doris.apache.org/releases/v3.0/release-3.0.0/',
    upgradeFocus: ['核对 FE、BE 运行时与配置', '对照热点报表计划及结果', '验证导入标签和物化视图刷新状态'],
  },
  connection: {
    id: 'doris', group: '分析与分布式', kind: 'JDBC', protocol: 'MySQL 协议 · FE', defaultPort: '9030',
    example: 'jdbc:mysql://fe.example:9030/retail', namespace: '连接到 FE，在会话中选择 Catalog 与数据库',
    tls: '核对 FE 的 TLS 配置与驱动证书校验', note: 'SQL 使用 query_port，导入 HTTP 端口和 BE 心跳端口不能接收 MySQL 握手。',
    docs: 'https://doris.apache.org/docs/3.x/db-connect/database-connect/',
  },
  release: { slug: 'doris-3.0', title: 'Apache Doris 3.0' },
  source: 'https://doris.apache.org/docs/3.x/gettingStarted/quick-start/',
  keywords: ['明细表', '分桶', '日销售额'],
} satisfies ProductAddition;
