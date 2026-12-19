import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'h2', name: 'H2', family: '关系型 · Java 嵌入式与服务端', license: 'MPL 2.0 或 EPL 1.0',
    positioning: 'Java 应用可把 H2 嵌入进程，按测试创建一套命名内存库，也可以用文件保存桌面应用数据。',
    model: '以数据库、模式、表和约束组织数据。文件模式使用 MVStore 保存数据，命名内存库的寿命由进程与连接共同决定。',
    query: 'SQL 与 JDBC；用 MERGE INTO … KEY 按业务键覆盖快照，用 EXPLAIN ANALYZE 核对实际扫描行数。',
    transactions: ['由 JDBC 连接控制提交与回滚', '并发更新同一行要考虑锁等待与超时', '建表等 DDL 可能提交当前事务，和回滚测试分开执行'],
    indexes: ['主键或唯一约束保护业务标识', '组合索引可按店铺和时间组织查询', '比较执行计划与实际扫描量，避免给小表堆索引'],
    scaling: ['同一 JVM 内可用连接池共享命名库', '跨进程访问可选独立 TCP 服务', '混合模式用于共享本地文件，不提供分布式分片'],
    deployment: ['测试使用 jdbc:h2:mem: 前缀', '本地文件库单独管理数据目录', '跨进程访问时由服务管理文件与监听端口'],
    useCases: ['Java 持久层单元与集成测试', '离线桌面应用数据', '教学或演示用的短生命周期库'],
    limitations: ['兼容模式只覆盖部分方言差异', '进程退出后内存库数据消失', '文件格式迁移需要与引擎版本一起规划'],
    recommendation: '需要快速启动、可丢弃的 JDBC 测试库时选 H2。依赖目标数据库锁行为、扩展或查询计划的用例，还需在对应引擎验证。',
  },
  guide: {
    intro: '两次连接使用相同 SQL，却可能看到不同的数据。先确认连接落在哪个进程、哪个库和哪个模式，再分析查询。',
    goals: ['识别私有内存库与命名库', '解释连接池关闭后表消失的原因', '设计覆盖写入的重试实验'],
    concepts: [
      { title: '命名内存库', summary: '在同一 JVM 和类加载环境里，同名连接可以共享同一份数据。', points: ['无名称时每条连接使用私有库', '命名库需要相同的 JDBC 名称', '独立 Shell 进程看不到应用内存库'] },
      { title: '生命周期', summary: '默认在最后一条连接关闭后关库。测试框架的连接池可能比单次请求存活更久。', points: ['区分归还连接与关闭物理连接', 'DB_CLOSE_DELAY=-1 会延长内存库寿命', '按测试分配库名，防止上一次结果污染下一次'] },
      { title: 'SQL 兼容模式', summary: 'MODE 用于适配部分语法和规则，不能由此推断线上数据库行为。', points: ['比较未加引号的列名', '验证日期、空值和小数处理', '把目标库专有查询列为独立测试'] },
    ],
    versionModel: '以下版本用于回顾兼容性。先读固定的小版本变更，再决定文件、驱动和测试脚本是否一起迁移。',
    versions: [
      { line: 'H2 2.3.232', changes: ['支持指定版本生成 UUID', '修复日期降序排列与部分关联子查询问题'], impact: '对排序、并列值和关联子查询保留预期结果。' },
      { line: 'H2 2.2.224', changes: ['修正 2.2.222 的性能回退'], impact: '在相同样例和 JVM 设置下复测慢查询。' },
      { line: 'H2 2.0.202', changes: ['从 1.4.200 跨入 2.x 时类型与标识列规则改变', '系统目录结构调整'], impact: '按迁移指南用旧引擎导出脚本，在新库导入并复核。' },
    ],
    officialReleaseNotes: 'https://www.h2database.com/html/changelog.html',
    upgradeFocus: ['记录实际加载的 JDBC 驱动版本', '在副本核对小数精度与标识列生成规则', '以业务键和汇总值验证导入结果'],
  },
  connection: {
    id: 'h2', group: '关系型', kind: 'JDBC', protocol: '嵌入式 JDBC 或 H2 TCP', defaultPort: '嵌入式无端口，TCP 9092',
    example: 'jdbc:h2:mem:orders', namespace: 'orders 是命名内存库，默认模式为 PUBLIC',
    tls: '嵌入式无网络传输。远程 TLS 连接使用 jdbc:h2:ssl:// 前缀。',
    note: '内存库默认在最后一条连接关闭后消失。排查文件路径时使用 IFEXISTS=TRUE 防止误建空库。',
    docs: 'https://www.h2database.com/html/features.html',
  },
  release: { slug: 'h2-2.3.232', title: 'H2 2.3.232' },
  source: 'https://www.h2database.com/html/quickstart.html',
  keywords: ['JDBC 命名内存库', 'MERGE INTO KEY', 'EXPLAIN ANALYZE'],
} satisfies ProductAddition;
