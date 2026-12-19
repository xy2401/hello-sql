---
aside: false
---

<script setup>
import DatabaseSelector from './DatabaseSelector.vue';
</script>

# 数据库选型助手

先选业务用途，再按部署方式缩小范围。点击产品名查看版本、查询方式和限制。地址栏会保留当前筛选条件，方便分享同一组候选产品。

<DatabaseSelector />

## 写一份可以复核的选型结论

1. 在产品手册或 [查询案例库](/reference/examples/) 选出与业务接近的查询，列明输入规模、目标延迟和写入频率。手册示例提供预期输出，采集案例附带实际运行环境和采集状态。
2. 对照 [事务与一致性](/matrix/transactions)，写清哪些修改必须一起成功，哪些读取可以稍后可见。
3. 根据 [扩展、复制与分片](/matrix/scaling) 列出容量、恢复时间、备份演练和人员维护成本。
4. 在目标部署条件下验证最差情况。浏览器运行结果只说明本地语义，不能代替服务端性能与容灾实测。
