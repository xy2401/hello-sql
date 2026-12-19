<script setup>
import Operations from './Operations.vue'

const staff = `WITH RECURSIVE
  employees(id, name, dept, manager_id, salary) AS (
    VALUES (1, '乔远', '管理', NULL, 24000),
           (2, '陈溪', '研发', 1, 19000),
           (3, '李晓', '仓储', 1, 15000),
           (4, '张林', '研发', 2, 16000),
           (5, '周禾', '研发', 2, 16000),
           (6, '林峻', '仓储', 3, 12000),
           (7, '罗文', '仓储', 6, 10500)
  ),
  org(id, depth, path) AS (
    SELECT id, 0, name FROM employees WHERE manager_id IS NULL
    UNION ALL
    SELECT e.id, o.depth + 1, o.path || ' / ' || e.name
    FROM employees AS e
    JOIN org AS o ON e.manager_id = o.id
  )
SELECT o.depth, o.path, e.dept, e.salary,
       DENSE_RANK() OVER (
         PARTITION BY e.dept ORDER BY e.salary DESC
       ) AS dept_rank
FROM org AS o
JOIN employees AS e ON e.id = o.id
ORDER BY o.depth, e.id;`

const stock = `WITH
  stock_movements(id, warehouse, sku, day, delta) AS (
    VALUES (1, '东仓', 'A', '2026-03-01', 10),
           (2, '东仓', 'A', '2026-03-02', -8),
           (3, '东仓', 'A', '2026-03-02', -4),
           (4, '东仓', 'A', '2026-03-03',  7),
           (5, '东仓', 'B', '2026-03-01',  6),
           (6, '东仓', 'B', '2026-03-03', -2),
           (7, '西仓', 'A', '2026-03-01',  8),
           (8, '西仓', 'A', '2026-03-03', -3)
  ),
  ledger AS (
    SELECT *,
           SUM(delta) OVER (
             PARTITION BY warehouse, sku
             ORDER BY day, id
             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
           ) AS balance
    FROM stock_movements
  )
SELECT id, warehouse, sku, day, delta, balance,
       CASE WHEN balance < 0 THEN '核查' ELSE '正常' END AS status
FROM ledger
ORDER BY warehouse, sku, day, id;`
</script>

# 员工与仓储数据集

两组数据来自一家虚构的零售公司。第一组用来追踪汇报关系，第二组用来追踪货品去向。每段 SQL 都包含完整样例，点击运行时才会启动 SQLite 临时工作区。修改输入再运行即可验证自己的推测。

## 员工组织树与部门排名

人事团队希望在一张表里展示每名员工的汇报路径与部门薪资排名。`employees` 有 7 名员工，`id` 唯一，`manager_id` 指向直属经理。最高负责人没有直属经理。`dept` 是部门，`salary` 是月薪，单位为元。

<Operations title="员工汇报路径与部门排名" :source="staff" />

**预期结果**共 7 行。`depth` 从 0 开始，罗文位于第 3 层，路径为「乔远 / 李晓 / 林峻 / 罗文」。同属研发的张林和周禾薪资相同，都排第 2。薪资排名窗口只按部门分区，与组织树层级无关。

### 找出一个主管下面的全部员工

尝试只显示李晓的下属，不包括李晓本人。递归起点与最后的过滤条件分别应该改在哪里？

::: details 核对答案
把递归起点中的 `WHERE manager_id IS NULL` 改为 `WHERE id = 3`，再在末尾 `ORDER BY o.depth` 之前添加 `WHERE o.depth > 0`。应当剩下林峻和罗文。此时薪资排名只比较所选下属。若需保持全公司部门排名，应先在全部员工上用窗口函数求名次，再连接筛选后的组织树。
:::

这组数据保证层级无环。导入外部组织数据时要另行识别孤立记录和循环汇报关系。原理参见[递归与 CTE](/reference/learn/cte)和[窗口函数](/reference/learn/window-rank)。

## 库存流水与负数预警

仓库主管发现月末余量正常，却收到过超卖报告。`stock_movements` 记录 8 笔流水，`warehouse` 标识仓库，`sku` 标识商品，`day` 是业务日期，`id` 越小代表同一天越早入账。正的 `delta` 表示入库，负值表示出库，流水开始时各仓各品的库存均为 0 件。

<Operations title="逐笔库存余额" :source="stock" />

**预期结果**共 8 行。东仓 A 商品的余额依次是 10、2、−2、5 件。只有第 3 笔需要核查，3 月 3 日补货掩盖了此前的缺口。西仓 A 商品也剩 5 件，两个仓的同名商品要分开累计。

`PARTITION BY warehouse, sku` 决定哪些流水属于同一本账。`ORDER BY day, id` 确定同日多笔出入库的顺序，`ROWS` 指定累计到当前这一行。

### 统计每种库存的期末与最低余额

保留前面的两个 CTE。把最后一段从 `SELECT id, warehouse` 开始的查询替换为下面的内容。先想一想，为什么期末余额不能直接取最大的 `balance`？

::: details 参考 SQL 与结果
```sql
SELECT warehouse, sku,
       SUM(delta) AS closing,
       MIN(balance) AS lowest_after_movement
FROM ledger
GROUP BY warehouse, sku
ORDER BY warehouse, sku;
```

| 仓库 | 商品 | 期末 | 发生流水后的最低余额 |
| --- | --- | ---: | ---: |
| 东仓 | A | 5 | −2 |
| 东仓 | B | 4 | 4 |
| 西仓 | A | 5 | 5 |

期初为零，所以期末等于所有变动量之和。东仓 A 的最高值为 10 件，出现在第一笔入库后，期末只有 5 件。最低余额的统计范围从首笔入账后开始，不含期初的 0。
:::

想继续观察多人争抢同一件商品时的行为，可用[事务与行锁模拟器](/reference/internals/transactions)。若要分析实际订单明细与支付，回到[电商数据字典](/reference/datasets/)。
