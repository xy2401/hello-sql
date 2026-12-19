import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'qdrant', name: 'Qdrant', family: '向量数据库 · 带条件检索', license: 'Apache 2.0',
    positioning: '面向检索服务，在一个请求中组合向量相似度、类别、范围或地理位置等条件。',
    model: '集合保存点。每个点包含整数或 UUID 标识、向量，以及描述业务属性的 payload。',
    query: 'REST / gRPC；Query Points 支持相似度查询，Scroll 按条件遍历，Retrieve 按 ID 读取。',
    transactions: ['Upsert 对同一 ID 覆盖整个点', 'wait=true 等待操作实际应用', '多副本读写一致性与多表事务需分开评估'],
    indexes: ['HNSW 用于近似向量检索', 'keyword 索引适合类别精确过滤', 'exact=true 可提供对照结果'],
    scaling: ['分片决定数据分布', '副本数影响容量与故障恢复', '按租户分布评估热点与过滤开销'],
    deployment: ['单机二进制程序', '单机容器与持久卷', '多节点自托管集群'],
    useCases: ['带标签的图书检索', '知识库分组召回', '相似商品推荐'],
    limitations: ['近似结果需要校验召回率', '过滤性能受字段索引与选择性影响', '需单独处理业务数据和向量之间的同步'],
    recommendation: '查询经常带有业务类型或区间限制时，先用小样本校验过滤语义，再比较不同选择性下的延迟。',
  },
  guide: {
    intro: '以检索图书为例，先让载荷决定哪些资料能参与排序，再用向量比较相似性。',
    goals: ['分清点、向量与载荷', '选择合适的字段索引', '解释带过滤查询的 Top‑K'],
    concepts: [
      { title: '点标识', summary: '上游记录和点之间要能追溯。', points: ['分配稳定的整数或 UUID', '避免不同来源意外共用 ID', '重试前确认向量和完整载荷'] },
      { title: '载荷过滤', summary: '将离散类别和相似度分数分别处理。', points: ['类别字段使用 keyword', 'must 组合必要条件', '回传 payload 校验过滤结果'] },
      { title: '近似与精确', summary: '先确定匹配范围内的正确答案，再做性能取舍。', points: ['用 exact 查询建立基线', '扫描不同的 hnsw_ef 取值', '记录召回率及尾部延迟'] },
    ],
    versionModel: '先核对服务端 API，再检查语言客户端是否暴露所需字段。这里选择三个历史功能节点。',
    versions: [
      { line: 'Qdrant 1.15.0', changes: ['增加最大边际相关性检索', '全文索引支持短语匹配与停用词'], impact: '需要多样性时，单独比较排序相关性与重复内容比例。' },
      { line: 'Qdrant 1.13.0', changes: ['引入严格模式', '增加 HNSW 的 GPU 建索引支持'], impact: '重放未建索引的过滤条件，确认严格模式下允许的操作。' },
      { line: 'Qdrant 1.10.0', changes: ['引入统一 Query API', '支持多向量表示'], impact: '检查客户端是否仍只支持旧搜索请求。' },
    ],
    officialReleaseNotes: 'https://github.com/qdrant/qdrant/releases',
    upgradeFocus: ['检查跨版本兼容路径', '验证快照恢复和点 ID 完整性', '重放带过滤和不带过滤的查询'],
  },
  connection: {
    id: 'qdrant', group: 'NoSQL', kind: 'HTTP', protocol: 'REST / gRPC', defaultPort: '6333 / 6334',
    example: 'http://127.0.0.1:6333/collections', namespace: 'REST 路径中选择 collection，点由 ID 定位。',
    tls: '远程使用 HTTPS 或启用 TLS 的 gRPC。', note: '6333 为 HTTP 接口，6334 为 gRPC。不要把管理密钥写入 URL。',
    docs: 'https://qdrant.tech/documentation/quickstart/',
  },
  release: { slug: 'qdrant-1.15.0', title: 'Qdrant 1.15.0' },
  source: 'https://qdrant.tech/documentation/quickstart/',
  keywords: ['Query Points', 'payload', 'HNSW'],
} satisfies ProductAddition;
