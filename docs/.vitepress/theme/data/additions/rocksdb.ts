import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'rocksdb', name: 'RocksDB', family: '嵌入式 · LSM 键值', license: 'Apache 2.0 或 GPLv2',
    positioning: '把有序键值存储嵌入应用，按列族分隔事件与索引，针对持续写入、点查和范围读取调整资源。',
    model: '列族内按比较器排序。内存表刷成 SST 文件后，后台压缩合并文件并逐步清理旧版本。',
    query: 'C++ API 与 ldb；使用 Get、MultiGet、Iterator、WriteBatch 以及可选事务接口。',
    transactions: ['WriteBatch 可跨列族原子更新', 'TransactionDB 提供悲观并发控制', 'OptimisticTransactionDB 需要处理提交时冲突'],
    indexes: ['为范围访问设计键顺序', '布隆过滤器可减少无效点查', '块缓存与索引块竞争内存，需要分别观测'],
    scaling: ['为不同列族分配写缓冲预算', '通过后台并发控制合并积压', '跨节点一致性由宿主系统提供'],
    deployment: ['本地库与应用一起发布', '编译时选择压缩库', '备份与检查点应独立演练恢复'],
    useCases: ['流式任务的本地状态', '需要按前缀读取的事件序列', '分布式系统内部的单机存储层'],
    limitations: ['后台整理可能拖慢前台写入', '内存预算须计入缓存和写缓冲', '没有独立 SQL 服务端口'],
    recommendation: '当业务以本地点查和批量写入为主，且能持续观测磁盘带宽与后台积压时，再评估列族和压缩策略带来的收益。',
  },
  guide: {
    intro: '每写入一个事件，还要更新用户的最近事件指针。两个键需要一起更新，读取方式却完全不同。',
    goals: ['把两种访问模式编码成键', '区分批写与冲突检测', '定位写入停顿和读取放大'],
    concepts: [
      { title: '列族隔离调优参数', summary: '同一数据库中的多个有序键空间可以使用不同配置。', points: ['集中管理列族句柄', '按负载分配写缓冲', '需要一致的修改放入同一批次'] },
      { title: '压缩合并的代价', summary: '合并把多个文件中的重叠范围重新组织成有序输出。', points: ['比较写入量与实际磁盘写入量', '观察待合并字节数', '检查 L0 文件堆积与写停顿是否同时发生'] },
      { title: '读取的成本', summary: '一次点查可能要检索多个候选文件，范围扫描还要合并有序结果。', points: ['测试存在与缺失两类键', '比较缓存命中率', '用一致快照核对事件与指针'] },
    ],
    versionModel: '按发布说明选择三个版本，分别关注依赖、文件系统与异步扫描行为。',
    versions: [
      { line: 'RocksDB 10.0.1', changes: ['10.0 系列要求 Zstandard 至少为 1.4.0', '新增限制列族内存表写入的选项'], impact: '升级前检查压缩依赖，区分导入专用列族与普通可写列族。' },
      { line: 'RocksDB 9.0.0', changes: ['增加点查使用 FSBuffer 的支持'], impact: '自定义文件系统应重新验证缓冲区生命周期。' },
      { line: 'RocksDB 8.0.0', changes: ['异步扫描在不支持所需 I/O 能力时可能返回 NotSupported'], impact: '验证宿主环境并准备同步读取路径。' },
    ],
    upgradeFocus: ['盘点选项与压缩库', '在副本中回放写入和重启', '比较稳态和合并期延迟'],
    officialReleaseNotes: 'https://github.com/meta/rocksdb/releases',
  },
  connection: {
    id: 'rocksdb', group: 'NoSQL', kind: '嵌入式', protocol: 'C++ 库调用 / ldb', defaultPort: '无',
    example: 'rocksdb::DB::Open(options, "./events-db", &db)', namespace: '目录 → 列族 → 字节键',
    tls: '本地文件访问，依赖宿主权限', note: '示例打开默认列族。已有多个列族时需按实际配置打开所有必需句柄。',
    docs: 'https://github.com/meta/rocksdb/wiki/Basic-Operations',
  },
  release: { slug: 'rocksdb-10.0.1', title: 'RocksDB 10.0.1' },
  source: 'https://github.com/meta/rocksdb/wiki/Basic-Operations',
  keywords: ['LSM', '列族', 'SST', 'WriteBatch', 'ldb'],
} satisfies ProductAddition;
