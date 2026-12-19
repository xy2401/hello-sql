# 电商数据字典

<script setup>
import { ecommerceSql, shopVariation } from '../../.vitepress/theme/data/ecommerce'
</script>

这家虚构的小店经营咖啡、文具和日用品。你可以从 [第一笔订单](/reference/exercises/?id=first-order) 开始查询，或直接做 [订单对账](/reference/projects/)。练习页每次都会创建新的临时库。

若要练习部门层级和库存流水，可以切换到 [员工与仓储数据集](/reference/datasets/operations)。还可以尝试 [六个业务小案例](/reference/datasets/more)，练习流水、社交、网站、借阅、日志与评分分析。

## 先看表之间的关系

```text
customers ──< orders ──< order_items >── products
                  └────< payments
```

从客户到订单是一对多。从订单到明细、从订单到支付尝试也都是一对多。找出每个客户的消费总额时，先明确结果里的一行代表客户、订单还是商品。

| 表 | 样例行数 | 一行表示什么 | 主键 |
| --- | ---: | --- | --- |
| `customers` | 6 | 注册客户 | `id` |
| `products` | 7 | 在售或缺货商品 | `id` |
| `orders` | 12 | 顾客提交的订单 | `id` |
| `order_items` | 17 | 一笔订单中的一种商品 | `order_id, product_id` |
| `payments` | 12 | 一次支付尝试 | `id` |

## 字段说明

| 表 | 字段 | 含义 |
| --- | --- | --- |
| customers | `name`、`city`、`joined_on` | 姓名、城市、注册日。城市可为 NULL，姓名不保证唯一 |
| products | `name`、`category`、`price`、`stock` | 名称、品类、当前标价、当前库存件数 |
| orders | `customer_id`、`ordered_on` | 对应 customers.id、下单日期 |
| orders | `status`、`total` | 当前订单状态、订单总金额 |
| order_items | `order_id`、`product_id` | 对应 orders.id 和 products.id |
| order_items | `qty`、`unit_price` | 数量、下单时的成交单价。以这两个字段计算明细金额 |
| payments | `order_id`、`channel` | 对应 orders.id、支付渠道 |
| payments | `status`、`amount` | 本次支付尝试的状态和金额 |

金额均为**整数分**，转换成元时除以 `100.0`。日期用 `YYYY-MM-DD` 文本表示，精度为一天。一天多单时，题目会指定并列规则。

## 订单与支付的统计范围

订单有 `pending`（待付款）、`paid`（已付款）、`cancelled`（已取消）、`refunded`（已退款）四种状态。练习默认按**已付款订单**的下单日期及订单总额统计销售额。退款订单不计入。

付款记录分为 `success`（成功）和 `failed`（失败）。一笔订单可能支付失败后重试，也可能分两笔付款。样例保留了退款前的成功支付记录，没有单独记录退款流水，因此无法据此还原每日实际现金净流入。

::: tip 样例里的对账线索
订单 107 有两条明细和两条成功付款。直接连接两张表会得到四行。订单 111 刻意保留了明细与总额的差异，用来检查报表能否找出异常。
:::

## 查看完整数据

在 [SQLite 工作台](/playground/sqlite) 的新临时工作区中可以单独执行第一段脚本，再自由探索。它使用与练习区相同的建表与插入语句，表名已存在时不要重复执行。

<details>
<summary>建表与样例数据</summary>
<pre style="overflow:auto; max-height:460px; padding:16px; background:var(--vp-code-block-bg)"><code>{{ ecommerceSql }}</code></pre>
</details>

<details>
<summary>扩展数据（在样例库基础上执行一次）</summary>
<pre style="overflow:auto; max-height:460px; padding:16px; background:var(--vp-code-block-bg)"><code>{{ shopVariation }}</code></pre>
</details>

扩展数据增加了非连续订单号、同日订单、相同价格、无销售月份和额外的支付尝试。若同一条 SQL 只在第一组数据通过，可检查是否依赖了固定 ID、唯一排名或月份连续等假设。
