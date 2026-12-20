import { databaseBrands, type databaseProductBrandIds } from './databaseBranding';

export type VectorEntry = {
  id: typeof databaseProductBrandIds[number];
  access: string;
  storage: string;
  order: string;
  requirement: string;
};

const entries: VectorEntry[] = [
  { id: 'postgresql', access: '扩展模块', storage: 'vector / halfvec', order: '<=> 距离 ↑', requirement: 'pgvector · HNSW 或 IVFFlat' },
  { id: 'mysql', access: '部署受限', storage: 'VECTOR', order: 'DISTANCE 距离 ↑', requirement: '9.0 起有类型，距离函数核对部署。实测用 8.4 JSON_TABLE' },
  { id: 'mariadb', access: '内置类型', storage: 'VECTOR', order: 'VEC_DISTANCE_COSINE ↑', requirement: '11.7 起 · VECTOR INDEX' },
  { id: 'sqlite', access: '数组与函数', storage: 'JSON / BLOB', order: 'json_each 展开计算', requirement: '样本用 SQL 扫描，可选 sqlite-vec' },
  { id: 'duckdb', access: '数组与函数', storage: 'FLOAT[n]', order: 'array_cosine_similarity ↓', requirement: '数组精确计算，可选 VSS 扩展' },
  { id: 'oracle', access: '内置类型', storage: 'VECTOR', order: 'VECTOR_DISTANCE ↑', requirement: 'AI Vector Search · HNSW 或 IVF' },
  { id: 'sql-server', access: '内置类型', storage: 'VECTOR', order: 'VECTOR_DISTANCE ↑', requirement: '2025 支持 VECTOR，实测用 2022 OPENJSON' },
  { id: 'clickhouse', access: '数组与函数', storage: 'Array(Float32)', order: 'cosineDistance ↑', requirement: 'MergeTree · vector_similarity' },
  { id: 'doris', access: '数组与函数', storage: 'ARRAY<FLOAT>', order: 'COSINE_DISTANCE ↑', requirement: '3.x 精确计算，4.x 提供 ANN' },
  { id: 'starrocks', access: '数组与函数', storage: 'ARRAY<FLOAT>', order: 'cosine_similarity ↓', requirement: '区分精确函数与近似向量索引' },
  { id: 'oceanbase', access: '内置类型', storage: 'VECTOR', order: 'COSINE_DISTANCE ↑', requirement: '4.3.5 · MySQL 模式' },
  { id: 'tidb', access: '内置类型', storage: 'VECTOR', order: 'VEC_COSINE_DISTANCE ↑', requirement: '向量索引依赖 TiFlash' },
  { id: 'cockroachdb', access: '内置类型', storage: 'VECTOR', order: '<=> 距离 ↑', requirement: '向量索引与前缀列' },
  { id: 'yugabytedb', access: '扩展模块', storage: 'vector', order: '<=> 距离 ↑', requirement: 'YSQL · pgvector 与 ybhnsw' },
  { id: 'timescaledb', access: '扩展模块', storage: 'vector', order: '<=> 距离 ↑', requirement: 'pgvector，可选 pgvectorscale' },
  { id: 'mongodb', access: '搜索服务', storage: '数值数组 / BinData', order: 'vectorSearchScore ↓', requirement: 'Vector Search · ENN 或 ANN' },
  { id: 'redis', access: '搜索服务', storage: 'HASH / JSON', order: 'KNN 返回距离 ↑', requirement: '需查询引擎 · FLAT 或 HNSW' },
  { id: 'valkey', access: '扩展模块', storage: 'HASH / JSON', order: 'KNN 返回距离 ↑', requirement: '需 Valkey Search 模块' },
  { id: 'cassandra', access: '内置类型', storage: 'vector<float,n>', order: 'ANN OF 近邻优先', requirement: '5.0 · SAI 向量索引' },
  { id: 'scylladb', access: '部署受限', storage: 'vector<float,n>', order: 'ANN OF 近邻优先', requirement: '需配置向量搜索服务' },
  { id: 'elasticsearch', access: '搜索服务', storage: 'dense_vector', order: '_score ↓', requirement: 'kNN · 按映射核对索引类型' },
  { id: 'opensearch', access: '搜索服务', storage: 'knn_vector', order: '_score ↓', requirement: 'k-NN · 过滤能力与引擎有关' },
  { id: 'neo4j', access: '内置类型', storage: '数值列表 / VECTOR', order: 'vector.similarity.cosine ↓', requirement: '向量索引与图遍历' },
  { id: 'surrealdb', access: '数组与函数', storage: 'array<number>', order: 'vector::similarity::cosine ↓', requirement: '精确函数与 HNSW' },
  { id: 'milvus', access: '向量引擎', storage: 'FloatVector', order: 'COSINE 相似度 ↓', requirement: 'FLAT、HNSW 与 IVF 系列' },
  { id: 'qdrant', access: '向量引擎', storage: 'vector + payload', order: 'Cosine 得分 ↓', requirement: '精确扫描或 HNSW 候选' },
];

export const vectorProducts = entries.map(item => ({
  ...item, name: databaseBrands[item.id].name,
  slug: item.id === 'sql-server' ? 'mssqlserver' : item.id,
}));
