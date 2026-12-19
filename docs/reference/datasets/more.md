<script setup>
import Operations from './Operations.vue'
import { scenarios } from './scenarios'
</script>

# 六个业务小案例

每个例子都用 `WITH` 和 `VALUES` 定义一组独立的虚构数据。展开感兴趣的题目，改动一个值再运行。每次执行都使用新的 SQLite 内存库。

## 银行账户 · 已入账余额

账户 A 向 B 转账 3,000 分，另有待处理和已撤销的记录。每个账户还剩多少？只把 `posted` 计入净变动，把状态条件放在 `ON` 里保留没有流水的账户。

<details>
<summary>修改并运行账户流水</summary>
<Operations title="账户流水" :source="scenarios.bank" />
</details>

**核对**　A 余额 9,000 分，B 余额 8,000 分，C 仍有 800 分。三者总额不变。试着把 A 的待处理扣款改为已入账。

## 社交关系 · 共同好友

好友关系没有方向。用户 1 和 2 的共同好友是谁？`UNION` 补齐两个方向并去重，再用 `INTERSECT` 找出两个名单的交集。

<details>
<summary>修改并运行好友查询</summary>
<Operations title="共同好友" :source="scenarios.friends" />
</details>

**核对**　只返回编号 3 和 4。即使数据中同时有 `(2, 3)` 和 `(3, 2)`，编号 3 也只出现一次。

## 网站行为 · 购买漏斗

有多少次会话按顺序完成浏览、加购、付款？`seq` 表示会话内事件顺序。每步只统计满足此前所有条件的不同会话数。

<details>
<summary>修改并运行购买漏斗</summary>
<Operations title="会话漏斗" :source="scenarios.funnel" />
</details>

**核对**　3 次会话有浏览，2 次继续加购，1 次最终付款。A 重复付款只计一次，B 的付款早于加购。交换 B 的两个事件顺序，付款会话应增至 2。

## 图书借阅 · 截至某日的逾期记录

在 2026 年 3 月 10 日结束时，哪些书已经过期且尚未归还？到期当天仍可还书，观察日之后才归还的书也要计入当时的欠还清单。

<details>
<summary>修改并运行逾期查询</summary>
<Operations title="历史逾期清单" :source="scenarios.loans" />
</details>

**核对**　《溪流图鉴》逾期 5 天，《春游地图》逾期 1 天。把观察日改为 3 月 12 日，检查归还当天的处理方式。

## 服务日志 · 错误率异常

本次演练筛出至少收到 3 次请求、且 5xx 占比达到 25% 的服务。用 `HAVING` 同时检查样本量和原始比例，最后再四舍五入显示。

<details>
<summary>修改并运行服务日志统计</summary>
<Operations title="错误率统计" :source="scenarios.logs" />
</details>

**核对**　`orders` 为 66.7%，`search` 为 25.0%。`images` 只有 1 次请求，未达到样本量要求。

## 电影评分 · 每人只计最后一票

一名观众可能修改评分。按影片和观众分区，保留 `seq` 最大的记录，再计算至少有两名观众评分的影片均分。

<details>
<summary>修改并运行电影排行榜</summary>
<Operations title="电影评分" :source="scenarios.movies" />
</details>

**核对**　《海岛来信》4.5 星，《昨日灯火》4.0 星。观众 1 已将前者从 2 星改成 5 星。《十公里》只有一人打分，暂不上榜。

继续探索[员工与仓储数据集](./operations)，或用[电商数据](./)完成[订单对账](/reference/projects/)。
