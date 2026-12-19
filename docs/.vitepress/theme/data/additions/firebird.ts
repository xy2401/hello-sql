import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'firebird', name: 'Firebird', family: '关系型 · 原生服务与嵌入式', license: 'IDPL / InterBase Public License',
    positioning: 'Firebird 既能作为独立服务管理业务数据库，也可以随应用嵌入。适合需要本地部署、事务处理和数据库内过程逻辑的业务系统。',
    model: '数据库文件承载表、索引、视图、存储过程和触发器。客户端可以使用服务器上的别名定位文件。',
    query: 'SQL 与 PSQL；isql 可执行脚本、检查元数据和查询计划，UPDATE OR INSERT 可按业务键更新状态。',
    transactions: ['多版本记录支持并发读取', '长事务影响旧记录版本回收', 'isql 可以分别控制 DDL 提交与数据事务'],
    indexes: ['唯一索引保护业务标识', '5.0 支持只覆盖部分行的条件索引', 'SET PLANONLY 可查看计划而不运行查询'],
    scaling: ['同一服务器可以管理多个数据库', '逻辑复制需独立规划切换和监控', '并行维护操作要与线上负载协调'],
    deployment: ['服务端使用数据库别名管理路径', '嵌入式访问依赖本地引擎与文件权限', '为应用选择对应平台的客户端库或 Jaybird 驱动'],
    useCases: ['门店与本地业务系统', '嵌入式桌面数据库', '使用 PSQL 过程和触发器的应用'],
    limitations: ['文件格式与引擎兼容性需要核对', '嵌入式与网络连接的认证路径不同', '生产备份需验证恢复后的数据与元数据'],
    recommendation: '需要从本机文件平滑转向独立服务、同时保留数据库内业务逻辑时，可以比较 Firebird 的两种部署方式和维护成本。',
  },
  guide: {
    intro: '两次连接都指向同一台机器，使用文件路径与显式网络别名时可能经过不同的引擎和权限检查。先确认连接方式。',
    goals: ['读懂远程数据库别名', '识别 isql 的事务边界', '评估条件索引是否覆盖常见筛选'],
    concepts: [
      { title: '别名与连接方式', summary: '网络客户端提交数据库别名，由服务器决定实际数据文件位置。', points: ['在 databases.conf 核对别名', '显式主机名用于测试网络路径', '用 SHOW VERSION 核对客户端和服务器'] },
      { title: '多版本与事务', summary: '每次更新都会影响记录版本链。长时间持有快照可能让历史版本持续保留。', points: ['查询完及时结束事务', '确认 DDL 自动提交状态', '将写入冲突和重试纳入业务测试'] },
      { title: '条件索引', summary: '订单表中只有少量待处理记录时，可以让索引仅覆盖目标状态。', points: ['5.0 新库使用 ODS 13.1', '查询中保留与索引相同的过滤谓词', '使用计划对照实际访问方式'] },
    ],
    versionModel: '迁移先核对服务版本和磁盘结构版本 ODS，再评估新语法能否使用。',
    versions: [
      { line: 'Firebird 5.0', changes: ['新建数据库使用 ODS 13.1', '增加条件索引与 SQL 性能分析能力'], impact: '升级引擎后复查 ODS，并验证索引定义和计划。' },
      { line: 'Firebird 4.0', changes: ['加入时区类型和逻辑复制', '使用 ODS 13.0'], impact: '核对驱动的时区映射与复制运维流程。' },
      { line: 'Firebird 3.0', changes: ['统一服务架构并改进多核利用'], impact: '检查服务模式、并发连接和客户端认证。' },
    ],
    officialReleaseNotes: 'https://firebirdsql.org/file/documentation/release_notes/html/en/5_0/rlsnotes50.html',
    upgradeFocus: ['记录数据库的 ODS 与引擎版本', '在独立目录验证备份恢复', '比较约束、过程、触发器和访问计划'],
  },
  connection: {
    id: 'firebird', group: '关系型', kind: 'URI', protocol: 'Firebird TCP/IP', defaultPort: '3050',
    example: 'inet://db.example:3050/dispatch', namespace: 'dispatch 是服务器在 databases.conf 定义的数据库别名',
    tls: '原生连接按客户端和服务端的 WireCrypt 策略协商链路加密。',
    note: '示例为 Firebird 客户端使用的网络连接串。只给文件路径时可能进入嵌入式连接。',
    docs: 'https://firebirdsql.org/file/documentation/html/en/firebirddocs/qsg5/firebird-5-quickstartguide.html',
  },
  release: { slug: 'firebird-5.0', title: 'Firebird 5.0' },
  source: 'https://firebirdsql.org/en/firebird-5-0/',
  keywords: ['isql', 'UPDATE OR INSERT', '部分索引'],
} satisfies ProductAddition;
