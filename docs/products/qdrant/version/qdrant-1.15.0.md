# Qdrant 1.15.0

资料核对日期：2026-12-19。

**发布信息**　[官方发布文章](https://qdrant.tech/blog/qdrant-1.15.x/) 于 2025 年 7 月 18 日介绍 1.15.0。本节选用这个历史版本理解检索行为，[手册实测](/products/qdrant/#capture)已用 1.15.0 核对过滤与更新。详细变更见 [v1.15.0 发行说明](https://github.com/qdrant/qdrant/releases/tag/v1.15.0)。

## 留意哪些变化

最大边际相关性（MMR）允许排序时考虑已选内容之间的相似程度。其目标包含多样性。对照纯余弦排序时，建议额外记录重复资料比例与主题覆盖面，不能只看两组 ID 的重合率。

全文索引引入短语、停用词等能力。精确匹配资源标签仍可用 keyword。若用文本检索查中文书名，单独测分词和短语边界。此版本新增的二值量化方案也需要分别比较索引空间、召回与重排开销。

## 迁移检查

- [1.10.0](https://github.com/qdrant/qdrant/releases/tag/v1.10.0) 引入统一查询端点。升级早期客户端时，检查请求字段和响应中的点列表位置。
- [1.13.0](https://github.com/qdrant/qdrant/releases/tag/v1.13.0) 引入严格模式。若启用相关限制，请重放依赖未索引字段的过滤请求。
- 跨多个次版本时，按[升级指南](https://qdrant.tech/documentation/upgrades/)经过所需的中间版本。在备份副本上对比[固定样本](../syntax/#example)的过滤结果，再验证真实工作负载。保留可独立恢复的旧数据。
