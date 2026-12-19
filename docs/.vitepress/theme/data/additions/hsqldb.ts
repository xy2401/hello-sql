import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'hsqldb', name: 'HSQLDB', family: '关系型 · Java 嵌入式与服务端', license: 'HSQLDB License（基于 BSD）',
    positioning: 'HyperSQL 是 Java 关系数据库，支持内存目录与持久文件目录。它适合在应用进程内练习 SQL 标准语法，或通过独立服务器共享目录。',
    model: '目录下包含模式和表。持久文件目录中的 MEMORY 表在内存处理行，CACHED 表按需缓存磁盘数据，二者都可持久化。',
    query: 'JDBC 和 SqlTool；用 LISTAGG 输出有序清单，使用 EXPLAIN PLAN FOR 检查访问路径。',
    transactions: ['支持锁、MVLOCKS 和 MVCC 事务控制模式', '会话可显式设置自动提交', '目录关闭与连接关闭有不同生命周期'],
    indexes: ['主键与唯一约束建立索引', '按常用筛选列设计组合索引', 'EXPLAIN PLAN FOR 用于核对查询计划'],
    scaling: ['单进程嵌入便于本地部署', '服务器可同时暴露多个目录别名', '缓存表能降低大表全部驻留内存的压力'],
    deployment: ['内存测试使用 mem: 目录', '持久化使用 file: 加数据库文件前缀', 'HSQL 协议可从其他 JVM 访问服务器'],
    useCases: ['Java 应用的 SQL 回归测试', '带有本地数据目录的桌面程序', '学习标准 SQL 聚合与约束'],
    limitations: ['内存占用随表类型和数据量变化', '文件库须安排正常关闭与备份', '不能由单进程实验推断分布式部署表现'],
    recommendation: 'Java 项目需要在同一引擎中比较内存表和缓存表，或练习有序聚合时，可以优先考察 HSQLDB，并用实际工作负载验证资源需求。',
  },
  guide: {
    intro: '先区分数据目录和表的存放方式，再看两个会话能否访问同一份数据。这两个选择会直接影响重启后的结果。',
    goals: ['区分 mem: 目录与 MEMORY 表', '说明显式关库的作用', '用稳定排序生成可核对的明细清单'],
    concepts: [
      { title: '目录决定持久化边界', summary: '内存目录的内容随 JVM 退出而消失，文件目录则由同一前缀下的一组文件构成。', points: ['检查 JDBC URL 前缀', '持久库保留整组文件', '别把客户端工作目录当成服务端数据库路径'] },
      { title: '表类型决定内存开销', summary: '持久目录中的 MEMORY 表与 CACHED 表可针对不同数据量安排。', points: ['小型字典表可使用 MEMORY', '大型明细表可评估 CACHED', '比较重启恢复时间和内存占用'] },
      { title: '会话和数据库生命周期', summary: '关闭客户端连接和执行 SHUTDOWN 的作用范围不同。', points: ['默认最后一个连接关闭不会自动关库', '首个连接可指定 shutdown=true', '共享服务关库会影响其他用户'] },
    ],
    versionModel: '选择三个有明确行为变化的版本，分别检查聚合语法、时区与对象依赖。',
    versions: [
      { line: 'HSQLDB 2.7.4', changes: ['增加 LISTAGG 与 ANY_VALUE 聚合', '支持带格式模板的 CAST'], impact: '使用有序聚合时验证分隔符、排序键和空值。' },
      { line: 'HSQLDB 2.7.0', changes: ['AT TIME ZONE 支持区域时区名'], impact: '核对 JVM 时区数据和夏令时切换点。' },
      { line: 'HSQLDB 2.5.0', changes: ['可查询指定数据库对象的依赖和被依赖关系'], impact: '更改视图或表前先检查关联对象。' },
    ],
    officialReleaseNotes: 'https://hsqldb.org/',
    upgradeFocus: ['区分 Java 8 和模块化 JAR', '同时记录引擎与 SqlTool 版本', '在可恢复的副本中复核聚合和日期'],
  },
  connection: {
    id: 'hsqldb', group: '关系型', kind: 'JDBC', protocol: '嵌入式 JDBC 或 HSQL', defaultPort: '嵌入式无端口，HSQL 9001',
    example: 'jdbc:hsqldb:mem:dispatch', namespace: 'dispatch 是目录标识，默认模式为 PUBLIC',
    tls: '嵌入式无网络传输。加密服务使用 hsqls:// 和相应的证书配置。',
    note: '共享服务使用 jdbc:hsqldb:hsql://db.example:9001/dispatch，路径对应服务端配置的别名。',
    docs: 'https://hsqldb.org/doc/2.0/guide/running-chapt.html',
  },
  release: { slug: 'hsqldb-2.7.4', title: 'HSQLDB 2.7.4' },
  source: 'https://hsqldb.org/doc/2.0/guide/guide.html',
  keywords: ['SqlTool', 'MEMORY 与 CACHED', 'LISTAGG'],
} satisfies ProductAddition;
