# LevelDB 1.23

## 发布信息

[官方 1.23 说明](https://github.com/google/leveldb/releases/tag/1.23) 记录了建库时 MANIFEST 的同步处理，以及复用迭代位置时的 Seek 优化。对递增的相邻键反复定位时，工作负载与完全随机点查不同。

## 迁移验证

1. 在副本中逐个尝试打开已存在的库和创建新库。重新打开时禁用自动创建，确认失败时有明确状态。
2. 对相同数据分别做顺序遍历、递增 Seek 和随机 Seek，记录键集合与读取延迟。
3. 检查应用是否需要 [1.22 的 Windows 符号导出调整](https://github.com/google/leveldb/releases/tag/1.22)，并保留 [1.21](https://github.com/google/leveldb/releases/tag/1.21) 提及的空键与空值边界测试。升级前留存可恢复副本。

以上是复核建议，没有在本站执行原生库迁移。资料核对日期：2026-12-19。
