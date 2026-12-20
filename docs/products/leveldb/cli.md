# LevelDB 连接与执行

本页演示 C++ 应用如何打开存储目录。`leveldbutil` 用于检查指定文件的内容，常规查找由 `DB::Open` 和 `Get` 完成。下方 C++ 代码依据官方源码编写。[手册实测](/products/leveldb/#capture)通过 JNI 打开原生数据库，核对批写和重开结果。

## 一次写入，两次打开

在单独的练习路径保存为 `reading.cc`。第一次打开拒绝覆盖已有数据库，第二次打开禁止自动创建。这样既可以发现重复使用目录的错误，也能发现重启时意外指向了空目录。所有键值都是教学数据。

```cpp
#include <iostream>
#include <memory>
#include <string>
#include "leveldb/db.h"

int main() {
  leveldb::Options options;
  options.create_if_missing = true;
  options.error_if_exists = true;
  leveldb::DB* raw = nullptr;
  auto s = leveldb::DB::Open(options, "./reading-db", &raw);
  if (!s.ok()) { std::cerr << s.ToString(); return 1; }
  std::unique_ptr<leveldb::DB> db(raw);
  leveldb::WriteOptions writes;
  writes.sync = true;
  s = db->Put(writes, "user:01:001", "SQL");
  if (!s.ok()) { std::cerr << s.ToString(); return 2; }
  db.reset();

  options.create_if_missing = false;
  options.error_if_exists = false;
  raw = nullptr;
  s = leveldb::DB::Open(options, "./reading-db", &raw);
  if (!s.ok()) { std::cerr << s.ToString(); return 3; }
  db.reset(raw);
  std::string title;
  s = db->Get(leveldb::ReadOptions(), "user:01:001", &title);
  if (!s.ok()) { std::cerr << s.ToString(); return 4; }
  std::cout << title << '\n';
}
```

预期输出 `SQL`。程序退出时句柄自动释放。同步写入会等待相应的存储同步操作，性能成本取决于文件系统。它不验证整机故障后的恢复策略。第二次启动整段程序会遇到已存在的数据库，若要只读出之前的值，保留第二次打开与查询步骤。

## 查看文件内容

对已关闭的测试副本，假设其中确实存在名为 `000005.ldb` 的文件，可按下列形式查看。先列出实际文件名，别用编号推断版本。

```bash
leveldbutil dump ./reading-db/000005.ldb
```

工具看到的是单个文件中的条目。已有的更新、删除和其他文件中的版本可能改变当前查询结果。核对业务现值应重新调用 `Get`。若遇到进程锁冲突，先找到仍在持有该目录的应用，切勿通过删除锁文件强制并发写入。

官方参考 [LevelDB API](https://github.com/google/leveldb/blob/1.23/doc/index.md) 与 [leveldbutil 源码](https://github.com/google/leveldb/blob/1.23/db/leveldbutil.cc)。

资料核对日期：2026-12-19。
