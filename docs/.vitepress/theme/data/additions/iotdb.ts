import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'iotdb', name: 'Apache IoTDB', family: '工业时序数据库 · 树与表模型', license: 'Apache 2.0',
    positioning: '为设备测点保存带时间戳的观测值，支持按设备、时间区间与窗口汇总传感器数据。',
    model: '树模型以路径定位序列。表模型以 TIME、TAG、ATTRIBUTE 与 FIELD 表达时间、设备身份、属性与读数。',
    query: 'IoTDB SQL 与 Session API；客户端必须选择与数据相符的 table 或 tree 方言。',
    transactions: ['按设备、时间和测点核对重复写入', '批次失败要核对实际落库范围', '事件审计需要独立标识和保存原始记录'],
    indexes: ['按设备标签缩小范围', '限定时间区间帮助裁剪数据', '结合 TsFile 统计信息和执行计划分析扫描量'],
    scaling: ['ConfigNode 负责集群管理', 'DataNode 承担数据存储与查询', '按设备数、写入速率和保留期限估算容量'],
    deployment: ['单机部署便于验证测点模型', '分布式部署需规划副本与故障域', '边缘部署需测量本地存储与断网补传'],
    useCases: ['工业设备监测', '电表历史曲线', '多站点传感器汇总'],
    limitations: ['设备标识设计影响序列规模', '时区或精度配置会影响时间对齐', '业务订单的多实体事务宜单独设计'],
    recommendation: '当数据持续按设备上报，主要任务是查看趋势和时间窗口统计时，用真实频率测试乱序补写、查询与过期处理。',
  },
  guide: {
    intro: '用两台传感器的温度读数区分设备身份、采样时间与测量值。',
    goals: ['确认客户端所用方言', '区分设备标签和测量字段', '解释缺失值怎样影响均值与计数'],
    concepts: [
      { title: '模型和命名', summary: '树路径和表名的解释取决于当前方言。', points: ['连接后查询当前方言', '在表模型先选择数据库', '记录设备标签的顺序和含义'] },
      { title: '时间语义', summary: '相同数字在不同时间精度下对应不同采样时刻。', points: ['统一写入端时间精度', '记录客户端会话时区', '使用左闭右开的时间窗口'] },
      { title: '数据质量', summary: '缺测和零值在聚合时含义不同。', points: ['分别核对记录数和非空读数', '标注迟到数据与重放策略', '保留计算前的明细区间'] },
    ],
    versionModel: '按表模型能力选择版本，同时记录客户端、JDK、时区和时间精度。',
    versions: [
      { line: 'Apache IoTDB 2.0.11', changes: ['最低 JDK 提升到 17', 'EXPLAIN 支持 JSON 输出'], impact: '升级前确认每个服务进程所用的 Java 版本和计划解析方式。' },
      { line: 'Apache IoTDB 2.0.8', changes: ['允许自定义 TIME 列名', '增加查询延迟统计系统表'], impact: '检查是否有脚本写死默认时间列名。' },
      { line: 'Apache IoTDB 2.0.5', changes: ['发布树表双模型能力', '表模型引入窗口函数'], impact: '确认连接方言，再验证原树路径与映射视图的对应关系。' },
    ],
    officialReleaseNotes: 'https://iotdb.apache.org/UserGuide/latest-Table/IoTDB-Introduction/Release-history_apache.html',
    upgradeFocus: ['确认 JDK 与客户端版本', '保留时间精度、时区与设备名映射', '在同一时间窗口比较样本数和聚合值'],
  },
  connection: {
    id: 'iotdb', group: 'NoSQL', kind: 'SDK 参数', protocol: 'DataNode RPC / CLI', defaultPort: '6667',
    example: 'sbin/start-cli.sh -h 127.0.0.1 -p 6667 -u reader -sql_dialect table',
    namespace: '表模型先 USE 数据库，树模型按 root 开头的路径定位序列。',
    tls: '按服务端 RPC 和客户端的 TLS 配置匹配证书。', note: '连接 DataNode 的客户端端口，勿混用节点间通信端口。',
    docs: 'https://iotdb.apache.org/UserGuide/latest-Table/Deployment-and-Maintenance/Stand-Alone-Deployment_apache.html',
  },
  release: { slug: 'iotdb-2.0.11', title: 'Apache IoTDB 2.0.11' },
  source: 'https://iotdb.apache.org/UserGuide/latest-Table/SQL-Manual/QuickStart-Only-Sql_apache.html',
  keywords: ['时序', '设备标签', '时间窗口'],
} satisfies ProductAddition;
