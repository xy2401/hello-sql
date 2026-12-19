import type { ProductAddition } from './types';

export default {
  profile: {
    id: 'milvus', name: 'Milvus', family: '向量数据库 · 相似性检索', license: 'Apache 2.0',
    positioning: '把商品、文档或图片的向量表示与标量字段放在同一个集合中，按检索条件寻找相似对象。',
    model: 'Collection 定义主键、向量维度和标量字段。实体由主键标识，可按分区组织数据。',
    query: 'PyMilvus 与 REST API；search 执行向量检索，query 按条件取记录，get 按主键读取。',
    transactions: ['Strong 读取等待写入可见', 'Bounded 允许一定的可见性延迟', '涉及订单与库存的跨系统写入需要单独协调'],
    indexes: ['FLAT 用穷举建立精确基线', 'HNSW 用图索引缩小搜索范围', '为类别等过滤字段评估标量索引'],
    scaling: ['分片承担写入流量', '副本可用于扩展读取容量', '按过滤分布与分区倾斜评估收益'],
    deployment: ['Lite 在本地 Python 进程中试验', 'Standalone 部署单机服务', '分布式形态分别规划计算与存储'],
    useCases: ['知识片段检索', '图像相似性查询', '商品语义召回后再排序'],
    limitations: ['换模型后通常需要重新生成向量', '近似索引需要持续检查召回率', '本地 Lite 无法证明分布式吞吐量'],
    recommendation: '已有向量生成流程且需要组合类别过滤与相似性召回时，可先用精确查询建立评测集，再测近似索引。',
  },
  guide: {
    intro: '以课程资源检索为例，先明确一条向量代表的业务对象，再约定距离指标与写后读取方式。',
    goals: ['判断两组向量能否比较', '写出带资源类型过滤的 Top‑K 查询', '用精确基线检查近似索引'],
    concepts: [
      { title: '向量空间', summary: '维度相同只是第一道检查，编码方式也要相容。', points: ['记录模型与预处理版本', '固定维度并排除零向量', '使用相同的索引与查询度量'] },
      { title: '过滤与召回', summary: '先定义候选集合，再讨论哪些条目最相似。', points: ['把资源类型保存为标量字段', '在检索请求里表达过滤条件', '返回主键和类别核对遗漏'] },
      { title: '可见性与检索误差', summary: '读不到刚写入的条目和近似检索漏召回可能有不同原因。', points: ['按主键核实写入', '用 Strong 排除可见性延迟', '对照 FLAT 比较前 K 个主键'] },
    ],
    versionModel: '按服务端能力选择基线，另外记录 PyMilvus、Lite 以及部署清单的实际版本。',
    versions: [
      { line: 'Milvus 3.0.7', changes: ['REST v2 可选 Base64 输出浮点向量', '调整索引构建流水线'], impact: '显式核对响应编码并重新测量导入后的索引就绪时间。' },
      { line: 'Milvus 2.6', changes: ['引入 Woodpecker 原生日志方案', '改进 JSON 过滤能力'], impact: '盘点原有日志组件与过滤字段的兼容性。' },
      { line: 'Milvus 2.5', changes: ['增加基于 BM25 的全文检索', '支持文本分析器'], impact: '为专业术语补充关键词查询测试。' },
    ],
    officialReleaseNotes: 'https://milvus.io/docs/release_notes.md',
    upgradeFocus: ['保留原始文本和模型版本', '核对日志与对象存储的迁移路径', '比较过滤后的主键集合、召回率与延迟'],
  },
  connection: {
    id: 'milvus', group: 'NoSQL', kind: 'SDK 参数', protocol: 'PyMilvus / gRPC', defaultPort: '19530',
    example: 'MilvusClient(uri="http://127.0.0.1:19530", db_name="default")', namespace: '先选数据库，再给出集合名称。',
    tls: '远程连接核对 TLS、服务名与证书。', note: '本机示例未启用认证。生产凭据由运行环境提供，9091 是管理端口。',
    docs: 'https://milvus.io/docs/quickstart.md',
  },
  release: { slug: 'milvus-3.0.7', title: 'Milvus 3.0.7' },
  source: 'https://milvus.io/docs/quickstart.md',
  keywords: ['COSINE', 'FLAT', '标量过滤'],
} satisfies ProductAddition;
