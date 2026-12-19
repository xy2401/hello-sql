# RocksDB 连接与执行

这里用 `ldb` 在单机上读取本地库。假设你已经有与应用匹配的工具二进制，且当前工作目录是临时练习路径。程序参数里的 `--db=` 后面是目录名。每次调用都要重新打开目录，适合核对结果，不适合作为连续写入的性能测量。

## 建立一个全新的练习目录

以下 POSIX shell 示例只面向空白样本。`mktemp` 分配一个新父目录，让其中的 `events` 从不存在的状态开始。若输出与预期不同，停下并检查当前命令的退出状态，尤其要分清路径错误和键不存在。本站没有运行 ldb。

```bash
workdir=$(mktemp -d) || exit 1
db="$workdir/events"
./ldb --db="$db" --create_if_missing put evt:07:001 paid
./ldb --db="$db" get evt:07:001
./ldb --db="$db" batchput evt:07:002 shipped latest:07 evt:07:002
./ldb --db="$db" scan
```

预期第一次读取返回 `paid`。批次完成后，扫描结果应包含三条记录。相同的用户前缀让两条事件相邻，而最近事件指针排在它们后面。`batchput` 接受成对的键和值，提交的是一组更新。它无法自动判断另一个写入者是否刚修改过指针。

## 读取二进制内容

当键包含不可见字节或空白时，优先查看十六进制表示。文本模式的终端渲染可能把不可见字节当作换行或间隔。下面的命令只针对刚创建的练习库。

```bash
./ldb --db="$db" scan --hex
./ldb --db="$db" get --value_hex evt:07:001
```

如果遇到缺键，先检查当前列族和按字节编码后的键值。`evt:07:1` 与 `evt:07:001` 会定位到两个不同的键。在真实业务里还要考虑自定义比较器、前缀提取器以及旧压缩算法。官方工具提供 `--try_load_options` 尝试读取原选项文件，程序自定义的组件未必能靠配置自动恢复。不要为了消除报错而在未知路径随意开启自动建库。

## 应用内调用

需要低延迟时，应在应用中复用一个数据库句柄，检查每次操作的 Status。按键取值时分别处理 `ok()`、`IsNotFound()` 和读取错误。迭代器退出后检查 `status()`，结束前释放仍在使用的句柄与迭代器。使用多列族时，保存可重建各列族的配置。更多例子见 [官方 ldb 用法](https://github.com/meta/rocksdb/wiki/Administration-and-Data-Access-Tool) 与 [基本操作](https://github.com/meta/rocksdb/wiki/Basic-Operations)。

资料核对日期：2026-12-19。
