# LevelDB 有序键与批量写入

## 把用户时间线写入同一批次 {#example}

使用 [连接示例](../cli) 的全新练习库和已打开的 `db`，在第一次 `db.reset()` 之前插入下列片段。另在文件开头引入 `leveldb/write_batch.h` 与 `leveldb/iterator.h`。这里沿用默认字节比较器，数字使用等宽编码。

```cpp
leveldb::WriteBatch batch;
batch.Put("user:01:002", "JOIN");
batch.Put("user:01:010", "CTE");
batch.Put("user:02:003", "JSON");
batch.Delete("user:01:001");
s = db->Write(leveldb::WriteOptions(), &batch);
if (!s.ok()) { std::cerr << s.ToString(); return 5; }

{
  std::unique_ptr<leveldb::Iterator> it(db->NewIterator(leveldb::ReadOptions()));
  const leveldb::Slice prefix("user:01:");
  int count = 0;
  for (it->Seek(prefix); it->Valid() && it->key().starts_with(prefix); it->Next()) {
    std::cout << it->key().ToString() << " " << it->value().ToString() << '\n';
    ++count;
  }
  if (!it->status().ok()) { std::cerr << it->status().ToString(); return 6; }
  std::cout << count << '\n';
}
```

按示例推导，前缀范围只有 `002 JOIN` 和 `010 CTE`，计数为 2。`001` 已被该批次移除。如果保留原程序后半段，请把重开后的查询键改成 `user:01:002` 并核对返回值 `JOIN`。[手册实测](/products/leveldb/#capture)用 JNI 调用原生库，核对了相同的前缀范围、删除和重开结果。

## 排序与快照

试把 `002` 和 `010` 改成 `2` 与 `10`。比较器会先看到字符 1，导致 10 排在 2 前。若多次读取必须对应一个时间点，可通过 `GetSnapshot()` 获取快照并交给 `ReadOptions.snapshot`，迭代结束后调用 `ReleaseSnapshot()`。需要长期保留某条键值时应复制其字节，避免跨迭代步骤持有临时 Slice。

## 性能与错误

点查不存在的键与扫描整段前缀负载不同。分别测量命中、缺失和长区间的耗时。大扫描可尝试 `ReadOptions.fill_cache = false`，比较扫描后热点键的延迟。上面的计数在应用层完成，若使用额外计数键，要处理并发写入造成的丢失更新。

官方依据见 [迭代、批写和快照](https://github.com/google/leveldb/blob/1.23/doc/index.md) 及 [Slice 接口](https://github.com/google/leveldb/blob/1.23/include/leveldb/slice.h)。
