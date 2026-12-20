# RocksDB 事件写入与范围读取

## 同一批次更新事件和指针 {#example}

用 [ldb 例子](../cli) 中的临时目录，假设已有两条事件和一个最近事件指针。现在收到第三条事件。一次写入同时追加事件并移动指针，之后分别点查和扫描。

```bash
./ldb --db="$db" batchput evt:07:003 delivered latest:07 evt:07:003
./ldb --db="$db" get latest:07
./ldb --db="$db" get evt:07:003
./ldb --db="$db" scan
```

按键值推导，指针返回 `evt:07:003`，对应状态为 `delivered`。扫描有 4 个键，事件数为 3。不要把辅助键一起计入事件。相同的批次若重复执行，覆盖原来两个键；若较早的事件在之后重放，指针可能倒退。上面的 `ldb` 命令供复现。[手册实测](/products/rocksdb/#capture)以 10.10.1 的 C++ API 核对同一组事件，还保留了一份更新前的快照。

## 读写边界

在已经打开默认列族的 C++ 应用中，下面是同类操作。`db` 是指向已打开数据库的指针，`WriteBatch` 定义在 `rocksdb/write_batch.h` 中。

```cpp
rocksdb::WriteBatch batch;
batch.Put("evt:07:003", "delivered");
batch.Put("latest:07", "evt:07:003");
rocksdb::WriteOptions options;
options.sync = true;
auto status = db->Write(options, &batch);
if (!status.ok()) {
  std::cerr << status.ToString() << '\n';
}
```

若同一用户有多个写入者，需要把检查当前序号和写入新指针纳入并发协议。可以使用事务接口的 `GetForUpdate` 跟踪冲突，再按业务序号决定是否更新。使用快照只能固定读取视图。

## 定位读写瓶颈

从 `evt:07:` 开始 Seek，循环读取有效且仍以此前缀开头的键，退出后检查状态。分别记录前缀扫描的键数、缺失键点查时间与后台待合并数据量。写入速度下降时，比较 L0 文件堆积、写缓冲和磁盘带宽，避免只通过提高停顿阈值推迟问题。

官方资料见 [批写示例](https://github.com/meta/rocksdb/blob/main/examples/simple_example.cc)、[事务](https://github.com/meta/rocksdb/wiki/Transactions) 与 [写入停顿](https://github.com/meta/rocksdb/wiki/Write-Stalls)。
