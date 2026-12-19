# RocksDB 10.0.1

## 发布信息

[官方版本说明](https://github.com/meta/rocksdb/releases/tag/v10.0.1) 中的 10.0.1 条目日期为 2025 年 3 月 5 日。该版本增加列族选项 `disallow_memtable_writes`，便于让仅做文件导入的非默认列族拒绝普通内存表写入。该选项需要按列族用途评估。

## 迁移复核

- 从 9.x 升级时核实构建所用的 Zstandard。10.0 系列将最低支持版本调整为 1.4.0。细节见 [官方变更历史](https://github.com/meta/rocksdb/blob/v10.0.1/HISTORY.md)。
- 使用 [9.0](https://github.com/meta/rocksdb/releases/tag/v9.0.0) 的自定义文件系统或 [8.0](https://github.com/meta/rocksdb/releases/tag/v8.0.0) 的异步读取选项时，把目标主机的文件系统能力纳入测试。
- 在恢复出的副本上检查各列族的读写、批次重放、重新打开和合并后的数据。升级失败时用原部署和原检查点恢复。

本站未运行该版本。资料核对日期：2026-12-19。
