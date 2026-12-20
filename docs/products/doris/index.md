# Apache Doris 总览

适合明细事件持续写入、分析人员需要在同一份数据上反复筛选和汇总的场景。

对同一订单连续上报两次，明细表会留下几行？把原始事件笔数和去重订单数一起列出，再比较 [StarRocks 主键表](../starrocks/) 的更新路径。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [Apache Doris 3.0](./version/doris-3.0) 作为版本案例。另见 [官方资料](https://doris.apache.org/docs/3.x/gettingStarted/quick-start/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

单节点 Doris 3.0.8 运行四条销售明细。按日期分组，3 月 1 日为 3 笔、3500 分，次日为 1 笔、2400 分。重复事件查询返回空集。版本探针记录了具体的 `rc01` 构建号。

这次小样本实验为容器设置 4 个 CPU、8 GiB 内存和 655350 个文件描述符，并通过 `SKIP_CHECK_ULIMIT=true` 跳过启动脚本的限制检查。宿主机参数保持原样，这些设置只用于单副本练习。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="doris" />

<DatabaseProfile id="doris" />
