import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'leveldb', name: 'LevelDB', family: '嵌入式 · 有序键值', license: 'BSD 3-Clause',
    positioning: '把应用内的字节键和值保存在本地目录。用键的排序组织用户时间线，按前缀连续读取。',
    model: '键和值都是字节串。默认按字节序比较，数字若按十进制文本编码，需要事先确定宽度。',
    query: 'C++ API；Get 点查、Iterator 有序遍历和 WriteBatch 批量更新。',
    transactions: ['同一个 WriteBatch 中的更新原子生效', '快照为多次读取固定一个视图', '读后判断再写需要应用协调并发'],
    indexes: ['按键排序，默认比较原始字节', '布隆过滤器有助于排除不存在的键', '按值检索需自行维护辅助键或遍历'],
    scaling: ['单个进程可在线程间共享数据库句柄', '目录由一个进程持有', '分片、复制和故障切换由宿主系统设计'],
    deployment: ['链接到 C++ 应用', '指定受控的本地目录', '迁移时保留比较器和编码约定'],
    useCases: ['应用状态持久化', '按前缀列举用户事件', '离线小型索引'],
    limitations: ['没有内置 SQL 连接和聚合', '不提供网络数据库服务', '长时间保留快照会影响旧版本回收'],
    recommendation: '访问模式能稳定映射到有序键、且只由一个进程管理目录时，可先用 LevelDB 验证数据模型，再衡量是否需要额外的事务接口。',
  },
  guide: {
    intro: '设计一个用户最近阅读列表。查询先给用户编号，再按时间定位，键中的字段次序决定扫描范围。',
    goals: ['设计有序的复合字节键', '区分未命中和读取错误', '给同一组改动选择批写或快照'],
    concepts: [
      { title: '顺序来自键编码', summary: '默认比较器不会把文本当作数字。', points: ['先放经常等值筛选的用户编号', '对非负序号统一补零', '在每次迭代中检查前缀是否仍相同'] },
      { title: '写入与整理', summary: '小更新先到日志与内存表，整理后的有序文件继续合并。', points: ['区分写入完成与持久化要求', '测量整理期间的延迟', '预留重写旧文件所需的空间'] },
      { title: '快照的生命周期', summary: '多次读取使用同一份快照可以固定可见状态。', points: ['把快照放入 ReadOptions', '及时销毁迭代器', '完成后由对应的 DB 释放快照'] },
    ],
    versionModel: '选择三个上游版本说明中的维护点，分别关注恢复、链接和数据边界。',
    versions: [
      { line: 'LevelDB 1.23', changes: ['新建数据库时加强 MANIFEST 同步', '优化连续 Seek 的位置复用'], impact: '对照建库后重开以及递增访问的耗时。' },
      { line: 'LevelDB 1.22', changes: ['改善 Windows 上 WriteBatch::Handler 的符号导出'], impact: '使用动态库的程序需要重新链接并验证处理器。' },
      { line: 'LevelDB 1.21', changes: ['加入空键和空值测试', '调整原子操作实现'], impact: '用空值测试应用是否能与缺键区分。' },
    ],
    upgradeFocus: ['确保比较器名称和排序规则不变', '检查可选压缩库是否齐全', '用副本重新打开并抽查键范围'],
    officialReleaseNotes: 'https://github.com/google/leveldb/releases',
  },
  connection: {
    id: 'leveldb', group: 'NoSQL', kind: '嵌入式', protocol: 'C++ 库调用', defaultPort: '无',
    example: 'leveldb::DB::Open(options, "./reading-db", &db)', namespace: '本地目录 → 字节键',
    tls: '本地文件访问，依赖宿主权限', note: '应用负责目录生命周期。排查问题时先检查路径与进程锁。',
    docs: 'https://github.com/google/leveldb/blob/1.23/doc/index.md',
  },
  release: { slug: 'leveldb-1.23', title: 'LevelDB 1.23' },
  source: 'https://github.com/google/leveldb',
  keywords: ['WriteBatch', 'Iterator', '前缀扫描', '有序键值'],
} satisfies ProductAddition;
