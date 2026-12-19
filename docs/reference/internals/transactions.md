<script setup>
import TransactionSimulator from './TransactionSimulator.vue'
</script>

# 事务、MVCC 与行锁

最后一件商品还在货架上。会话 B 先扣掉库存，暂时没有提交。会话 A 查询会看到几件？如果 A 也尝试扣库存，会发生什么？

## 双会话演示

设 `inventory` 只有一行，`id = 1`、`stock = 1`。先在「重复读取」中观察 B 提交前后的值，切换 A 的隔离级别再看一次。然后选择「争抢库存」，让 B 分别提交和回滚。两张卡片显示各自最近一次操作，顶部有色线条标出当前步骤。

<TransactionSimulator />

这是按 PostgreSQL 语义编写的教学模拟，展示预设的执行顺序。它不会连接服务器、修改工作台数据或测量锁等待时间。实际执行时两条连接的调度会影响先后顺序。

## 读操作为什么能继续

PostgreSQL 使用多版本并发控制（MVCC）。更新产生新的行版本。普通 `SELECT` 根据快照判断哪些版本可见。B 已经把库存改成 0 但尚未提交时，A 仍可以读取较早的已提交版本 1。在本例中，B 的行锁不会阻止 A 的普通查询。

- **Read Committed（读已提交）** 下，A 的每条普通查询按该语句开始时的快照读取。B 提交后，A 再查会看到 0。
- **Repeatable Read（可重复读）** 下，A 在第一条非事务控制语句开始时取得事务快照。本例中 A 先读取了库存，B 后来提交，A 在同一事务中仍然读到 1。若将 A 的第一次读取移到 B 提交之后，快照中就已经是 0。
- 两种模式下，A 都能看见自己在当前事务之前的语句中所作的更改。B 若回滚，未提交的版本不会变成其他会话可读的已提交版本。

## 写操作为什么要等

想扣库存，可以把「库存足够」作为更新条件，并从同一条语句取回新值。

```sql
UPDATE inventory
SET stock = stock - 1
WHERE id = 1 AND stock > 0
RETURNING stock;
```

B 持有这行的写锁时，A 也尝试更新该行。A 需要等到 B 结束事务，接下来取决于 B 做了什么以及 A 的隔离级别。

| B 的动作 | A 使用 Read Committed | A 使用 Repeatable Read |
| --- | --- | --- |
| 提交 | 重新检查更新后的行。库存为 0，更新 0 行 | 目标行在 A 的快照之后已被 B 改写，发生 `40001` 错误 |
| 回滚 | A 可以继续更新原行，返回一行 0 | A 也可以继续更新原行，返回一行 0 |

「返回一行，值为 0」表示成功扣掉最后一件。「没有返回行」表示没有符合条件的库存。两者在业务上必须区分。

如果改用 `SELECT … FOR UPDATE` 先锁住目标行，读取也可能等待并发写入结束。锁定读取适合需要在事务内进一步判断的流程，持锁期间应避免等待人工操作或远程调用。

## 等待、死锁与重试

上面的等待是单向的。B 结束事务后，A 就能继续。如果 A 已经锁住商品 1 并等待商品 2，B 则持有商品 2 并等待商品 1，等待形成环，数据库可能中止其中一个事务并返回 `40P01`。同时更新多件商品时，按统一的商品编号顺序获取锁能减少这种冲突。

遇到 `40001` 序列化失败，先结束失败的事务，再从头执行整个事务，包括依据查询结果做出的条件判断。重试时重新读取库存并检查返回行数。外部发货或通知应有独立的去重措施，避免把重试变成重复履约。

可先用 [SQLite 单连接回滚实验](/reference/learn/transaction-rollback)实际观察提交边界，再对照[跨库事务与一致性](/matrix/transactions)。不同引擎同名隔离级别的具体行为需要分别核实。

本页场景依据 PostgreSQL 手册中的 [MVCC 概述](https://www.postgresql.org/docs/current/mvcc-intro.html)、[事务隔离](https://www.postgresql.org/docs/current/transaction-iso.html)、[行锁与死锁](https://www.postgresql.org/docs/current/explicit-locking.html)和[序列化失败处理](https://www.postgresql.org/docs/current/mvcc-serialization-failure-handling.html)。
