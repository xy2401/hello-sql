import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'yugabytedb', name: 'YugabyteDB', family: '分布式 SQL · YSQL', license: '数据库内核 Apache 2.0',
    positioning: '面向需要多节点复制和事务语义的应用。通过 PostgreSQL 协议访问 YSQL 时，数据仍由分布式存储层管理。',
    model: '关系表与二级索引可以分别划分为 Tablet。DocDB 存储键值，每组副本通过 Raft 复制。',
    query: 'YSQL 与 PostgreSQL 协议；另一接口 YCQL 有独立的数据模型与连接入口。',
    transactions: ['支持跨 Tablet 事务', '隔离与冲突行为需结合服务端配置核对', '遇到可重试错误时重新执行完整事务'],
    indexes: ['哈希键用于分布', '范围键定义组内扫描顺序', '非覆盖二级索引可能引入额外回表请求'],
    scaling: ['Tablet 切分和再平衡', '副本放置决定网络路径', '单个热门键仍可能集中读写'],
    deployment: ['yugabyted 可管理本地开发节点', 'YB-Master 管理集群元数据和分布', 'YB-TServer 承载 Tablet 和查询服务'],
    useCases: ['分布式关系事务', '按客户读取的事件时间线', '需要跨故障域部署的 YSQL 应用'],
    limitations: ['跨区多数派确认会增加写延迟', 'PostgreSQL 扩展与运维命令需逐项验证', '主键选择影响分布式访问成本'],
    recommendation: '在迁移前对照 YSQL 兼容范围，并用最繁忙客户和跨区域事务测量存储请求与尾部延迟。',
  },
  guide: {
    intro: '一个客户最近三笔订单的查询，可能只访问一个 Tablet，也可能跨多个存储节点。先从主键拆分方式判断。',
    goals: ['区分 YSQL 与 YCQL 接口', '选择哈希键和范围键', '阅读分布式计划中的存储指标'],
    concepts: [
      { title: '复合主键', summary: '客户号负责分布，同一客户内的订单按时间排列。', points: ['写出客户等值条件', '用订单号处理时间相同的情况', '测试大客户的写入倾斜'] },
      { title: '分布式读路径', summary: 'SQL 层可向 DocDB 发起多次请求，取回行数不直接等于请求次数。', points: ['对照索引与表读取', '查看返回数据和扫描规模', '对照有无哈希键的计划'] },
      { title: '跨区域提交', summary: '多副本提交需要考虑领导者位置、往返时间和故障域。', points: ['列出关键业务所在区域', '分别测试单键与跨键写入', '记录重试的业务标识'] },
    ],
    versionModel: '产品发布系列与 YSQL 采用的 PostgreSQL 基线分开记录。STS 和 LTS 是不同的维护周期。',
    versions: [
      { line: 'YugabyteDB 2025.1', changes: ['稳定版 YSQL 基线从 PostgreSQL 11 迁至 15', '提供相应的大版本升级流程'], impact: '先核对扩展、类型与驱动，再验证升级最终确认步骤。' },
      { line: 'YugabyteDB 2024.2', changes: ['LTS 系列', '补丁扩展 EXPLAIN 分布式指标'], impact: '读取计划时保留精确补丁号并核对输出字段。' },
      { line: 'YugabyteDB 2024.1', changes: ['STS 系列采用年份编号', '不再支持部分第七代 Linux 发行版'], impact: '迁移前检查主机系统和运行库的支持情况。' },
    ],
    officialReleaseNotes: 'https://docs.yugabyte.com/stable/releases/ybdb-releases/v2025.1/',
    upgradeFocus: ['核对 YSQL 的 PostgreSQL 基线', '检查连接池和扩展', '保存分布式读写统计以便对比'],
  },
  connection: {
    id: 'yugabytedb', group: '分析与分布式', kind: 'URI', protocol: 'PostgreSQL 协议 · YSQL', defaultPort: '5433',
    example: 'postgresql://analyst@yb.example:5433/shop?sslmode=verify-full', namespace: '路径指定 YSQL 数据库，schema 由 search_path 或显式限定名确定',
    tls: '配置受信 CA，使用与证书匹配的主机名', note: '5433 是 YSQL 的常用直连端口，9042 为 YCQL，连接管理器启用后需重新核对映射。',
    docs: 'https://docs.yugabyte.com/stable/api/ysqlsh/',
  },
  release: { slug: 'yugabytedb-2025.1', title: 'YugabyteDB 2025.1' },
  source: 'https://docs.yugabyte.com/stable/quick-start/linux/',
  keywords: ['YSQL', '哈希分布', '范围扫描'],
} satisfies ProductAddition;
