# LevelDB 总览

把应用内的字节键和值保存在本地目录。用键的排序组织用户时间线，按前缀连续读取。

用三个阅读事件验证字节排序。对比 [RocksDB](../rocksdb/) 的列族和事务接口，判断一个有序键空间能否覆盖你的读写需求。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [LevelDB 1.23](./version/leveldb-1.23) 作为版本案例。另见 [官方资料](https://github.com/google/leveldb) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

通过 LevelDB JNI 1.8 调用原生库，批量写入与删除后，`user:01:` 前缀只留下 JOIN 和 CTE。重新打开目录后再次核对了删除结果及另一位用户的数据。实验复用了 Doris 镜像里的 JNI 库，未启动 Doris 服务。1.8 是绑定版本，单独的 LevelDB 1.23 源码构建仍属手册步骤。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="leveldb" />

<DatabaseProfile id="leveldb" />
