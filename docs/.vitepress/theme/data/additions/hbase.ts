import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'hbase', name: 'Apache HBase', family: '宽列数据库 · 有序行键', license: 'Apache 2.0',
    positioning: '在按行键有序组织的稀疏表中提供随机读写与范围扫描，适合按设备、账户或对象 ID 定位记录。',
    model: '行键、列族、列限定符和时间戳共同定位单元格版本，值按字节存储。',
    query: 'HBase Shell 与 Java API；Get 读取一行，Scan 遍历一段键空间，Put 写入列值。',
    transactions: ['单行修改具有原子性', '条件更新可以在行内检查并修改', '跨行扫描不保证读到同一个时间点的快照'],
    indexes: ['按行键字节序定位范围', 'Bloom Filter 减少无关文件探测', '多种查询入口可设计不同的访问表'],
    scaling: ['Region 覆盖连续键区间', 'RegionServer 托管多个 Region', '单调递增键可能把写入集中到一个 Region'],
    deployment: ['单机模式使用本地文件系统', '分布式部署通常配合 HDFS', '规划 ZooKeeper、Master 与 RegionServer 的可用性'],
    useCases: ['设备时间序列明细', '按账户编号读取事件', '海量稀疏属性更新'],
    limitations: ['行键选择决定扫描代价', '跨行统计通常需要额外计算', '分布式部署需要维护多个依赖服务'],
    recommendation: '当绝大多数请求都能给出完整行键或连续前缀时，先用真实键分布验证热点与扫描范围，再决定分区策略。',
  },
  guide: {
    intro: '从“查某台设备的一小时数据”倒推字节序、列族与 Region 边界。',
    goals: ['设计可按时间扫描的行键', '分清单元格版本和业务事件', '定位写入集中的原因'],
    concepts: [
      { title: '行键顺序', summary: '字节顺序决定哪些记录在逻辑上相邻。', points: ['把常用的等值条件放在前缀', '数字串按固定宽度补零', '把连续时间区间写成左闭右开'] },
      { title: '列族与历史', summary: '列族有独立的存储与保留策略。', points: ['一起访问的字段可放在同一列族', '按需要设置版本数和 TTL', '区分业务时间与版本时间戳'] },
      { title: '写入到读取', summary: '理解新增文件如何影响读放大。', points: ['追踪 WAL 与 MemStore', '观察刷盘后的 StoreFile 数量', '对照压缩、缓存和扫描延迟'] },
    ],
    versionModel: '选择服务端、客户端、JDK 和 Hadoop 的组合。下列版本用于解释 2.x 的演进，不表示当前最高版本。',
    versions: [
      { line: 'Apache HBase 2.6.7', changes: ['更新 Thrift 网关运行库', '增加查看客户端连接的能力'], impact: '若使用 Thrift，重放已有客户端的读写与异常处理。' },
      { line: 'Apache HBase 2.6', changes: ['JDK 17 有正式支持', '提供适配 Hadoop 3 的发布包'], impact: '记录分发包类别，避免运行时引入不兼容依赖。' },
      { line: 'Apache HBase 2.5', changes: ['JDK 17 处于初步支持阶段', '支持 JDK 11 组合'], impact: '迁移时把 JDK 与数据库版本分开验证。' },
    ],
    officialReleaseNotes: 'https://hbase.apache.org/downloads/',
    upgradeFocus: ['对照 JDK 与 Hadoop 支持矩阵', '备份配置并测试表快照还原', '复查关键前缀扫描与网关兼容性'],
  },
  connection: {
    id: 'hbase', group: 'NoSQL', kind: 'SDK 参数', protocol: 'ZooKeeper 引导 / HBase RPC', defaultPort: '2181 / 16020',
    example: 'hbase.zookeeper.quorum=zk1.example,zk2.example,zk3.example', namespace: '表名可写作 namespace:table，列使用 family:qualifier。',
    tls: '分别核对协调服务和 RPC 的认证与传输保护。', note: '示例采用 ZooKeeper 注册方式。2181 用于定位集群，读取行数据还需连接实际 RegionServer。',
    docs: 'https://hbase.apache.org/docs/single-page/',
  },
  release: { slug: 'hbase-2.6.7', title: 'Apache HBase 2.6.7' },
  source: 'https://hbase.apache.org/docs/getting-started/',
  keywords: ['RowKey', 'Region', '范围扫描'],
} satisfies ProductAddition;
