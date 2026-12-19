import { task, type Exercise } from './exerciseTask';

const project = task('实战');
export const projectTasks: Exercise[] = [
  project('audit-lines', '核对订单明细', '金额对账',
    '逐笔比对已付款订单金额与明细成交金额合计，找出有差异的订单。输出 id、total、items_total、diff。差额为订单金额减去明细合计，缺明细按 0。',
    '使用成交单价 unit_price。先按订单汇总数量乘单价，再左连接订单。',
    `WITH lines AS (
  SELECT order_id, SUM(qty * unit_price) AS subtotal
  FROM order_items GROUP BY order_id
)
SELECT o.id, o.total, COALESCE(subtotal, 0) AS items_total,
       o.total - COALESCE(subtotal, 0) AS diff
FROM orders o LEFT JOIN lines ON lines.order_id = o.id
WHERE o.status = 'paid' AND o.total <> COALESCE(subtotal, 0);`),
  project('split-pay', '识别拆分支付', '支付分析',
    '找出分两次或更多次成功付款的订单，输出 order_id、成功笔数 parts 和成功付款总额 received。失败重试不计入。',
    '先过滤成功支付，再按订单聚合，最后用 HAVING 判断笔数。',
    `SELECT order_id, COUNT(*) AS parts, SUM(amount) AS received
FROM payments WHERE status = 'success'
GROUP BY order_id HAVING COUNT(*) >= 2;`),
  project('payment-audit', '三方对账', '避免重复计数',
    '对每个已付款订单分别列出订单金额、明细合计、成功付款合计。输出 id、total、items_total、received，缺失的合计按 0，按订单号升序。',
    '明细和支付均为一对多。先独立汇总到订单粒度，再关联汇总结果。',
    `WITH lines AS (
  SELECT order_id, SUM(qty * unit_price) AS subtotal FROM order_items GROUP BY order_id
), receipts AS (
  SELECT order_id, SUM(amount) AS amount FROM payments WHERE status = 'success' GROUP BY order_id
)
SELECT o.id, o.total, COALESCE(l.subtotal, 0) AS items_total, COALESCE(r.amount, 0) AS received
FROM orders o
LEFT JOIN lines l ON l.order_id = o.id
LEFT JOIN receipts r ON r.order_id = o.id
WHERE o.status = 'paid' ORDER BY o.id;`, true),
  project('monthly-growth', '销售额环比', '增长分析',
    '按月汇总已付款订单。按月升序输出 month（YYYY-MM）、sales 和环比百分数 growth_pct（四舍五入到两位小数）。上一个自然月无销售或销售额为零时增长率为 NULL。',
    '用月初日期向前推一个月进行自连接。百分数分子乘 100.0，NULLIF 可处理分母为零。',
    `WITH months AS (
  SELECT date(ordered_on, 'start of month') AS dt, SUM(total) AS sales
  FROM orders WHERE status = 'paid' GROUP BY dt
)
SELECT strftime('%Y-%m', m.dt) AS month, m.sales,
       ROUND(100.0 * (m.sales - p.sales) / NULLIF(p.sales, 0), 2) AS growth_pct
FROM months m LEFT JOIN months p ON p.dt = date(m.dt, '-1 month')
ORDER BY m.dt;`, true),
  project('basket', '购物篮组合', '商品搭配',
    '统计在同一笔已付款订单中共同出现的商品对。输出较小商品号 first_id、较大商品号 second_id、共同订单数 baskets，仅保留共同出现过的组合。',
    '同一订单内自连接明细。限制左侧商品号小于右侧可以消除自己和镜像组合。',
    `SELECT a.product_id AS first_id, b.product_id AS second_id, COUNT(*) AS baskets
FROM order_items a JOIN order_items b
  ON a.order_id = b.order_id AND a.product_id < b.product_id
JOIN orders o ON o.id = a.order_id
WHERE o.status = 'paid' GROUP BY a.product_id, b.product_id;`),
  project('conversion', '首购转化', '客户分析',
    '以注册月份分组，计算注册日起 7 个自然日内（第 0 到第 6 天）有过已付款订单的客户数。按月升序输出 cohort（YYYY-MM）、注册人数 signups、转化人数 buyers。',
    '以客户为主表，在 ON 中限定付款和日期范围。计数时使用 DISTINCT 消除重复购买。',
    `SELECT substr(c.joined_on, 1, 7) AS cohort,
       COUNT(DISTINCT c.id) AS signups, COUNT(DISTINCT o.customer_id) AS buyers
FROM customers c LEFT JOIN orders o ON c.id = o.customer_id AND o.status = 'paid'
  AND o.ordered_on BETWEEN c.joined_on AND date(c.joined_on, '+6 days')
GROUP BY cohort ORDER BY cohort;`, true),
  project('sales-top', '商品销售额榜单', '销售额排行',
    '按已付款订单的明细成交额，找出销售额最高的 3 种商品。按明细销售额降序、同额按商品号升序，输出 product_id、name、sales（分）。',
    '使用购买时的单价计算金额。不要把整单 total 累加到每种商品上。',
    `SELECT i.product_id, p.name, SUM(i.qty * i.unit_price) AS sales
FROM order_items i JOIN products p ON p.id = i.product_id
JOIN orders o ON o.id = i.order_id
WHERE o.status = 'paid' GROUP BY i.product_id, p.name
ORDER BY sales DESC, i.product_id LIMIT 3;`, true),
  project('first-contact', '尚未下单的客户', '触达名单',
    '列出从未提交过任何订单的客户 id、name、joined_on，按注册日期升序、同日按 id 升序。即使只提交过取消订单也要排除。',
    '在 NOT EXISTS 子查询中只按客户号匹配，避免误选曾下单但尚未付款的客户。',
    `SELECT c.id, c.name, c.joined_on FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)
ORDER BY c.joined_on, c.id;`, true),
  project('repurchase-rate', '客户复购率', '客户口径',
    '统计至少购买一次的客户数 buyers、有两笔或更多已付款订单的客户数 repeats，以及复购人数占购买人数的百分数 repeat_pct（保留两位小数）。仅统计已付款订单。',
    '先将订单压缩为每个客户一行，再计算人数和比率，避免高频客户重复计入分母。',
    `WITH counts AS (
  SELECT customer_id, COUNT(*) AS n FROM orders WHERE status = 'paid' GROUP BY customer_id
)
SELECT COUNT(*) AS buyers, SUM(n >= 2) AS repeats,
       ROUND(100.0 * SUM(n >= 2) / COUNT(*), 2) AS repeat_pct FROM counts;`),
  project('category-leaders', '品类畅销推荐位', '分组 Top-N',
    '每个分类按已付款商品件数降序、同量按商品号升序取最多 2 种有销量的商品。输出 category、product_id、units、分类内序号 pos。',
    '先按分类和商品统计销量，再用 ROW_NUMBER 分配固定数量的展示位。并列不增加名额。',
    `WITH units AS (
  SELECT p.category, i.product_id, SUM(i.qty) AS units
  FROM products p JOIN order_items i ON i.product_id = p.id
  JOIN orders o ON o.id = i.order_id WHERE o.status = 'paid'
  GROUP BY p.category, i.product_id
), board AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY units DESC, product_id) AS pos
  FROM units
)
SELECT category, product_id, units, pos FROM board WHERE pos <= 2;`),
  project('retention', '首购次月留存', '自然月留存',
    '按首购月份输出 cohort（YYYY-MM）、首购人数 buyers、下一自然月仍购买的人数 retained。按月升序，包括最后一个月。仅统计已付款订单。',
    '一个月多次购买需要去重。以月初日期代表月份，下一自然月可用 date 加一个月。',
    `WITH activity AS (
  SELECT DISTINCT customer_id, date(ordered_on, 'start of month') AS dt
  FROM orders WHERE status = 'paid'
), firsts AS (
  SELECT customer_id, MIN(dt) AS first_day FROM activity GROUP BY customer_id
)
SELECT substr(f.first_day, 1, 7) AS cohort, COUNT(*) AS buyers, COUNT(a.customer_id) AS retained
FROM firsts f LEFT JOIN activity a ON a.customer_id = f.customer_id
  AND a.dt = date(f.first_day, '+1 month')
GROUP BY f.first_day ORDER BY f.first_day;`, true),
  project('duplicate-receipts', '寻找重复扣款线索', '异常分析',
    '一笔订单的成功收款合计超过订单总额时列为异常。输出 order_id、total、成功收款 received 和超收金额 excess。若没有异常，仍输出一行，前两列为 NULL、后两列为 0。',
    '先按订单汇总成功付款。用 NOT EXISTS 控制是否追加无异常占位行，防止把拆分付款误判为重复扣款。',
    `WITH exceptions AS (
  SELECT o.id AS order_id, o.total, SUM(p.amount) AS received, SUM(p.amount) - o.total AS excess
  FROM orders o JOIN payments p ON p.order_id = o.id WHERE p.status = 'success'
  GROUP BY o.id, o.total HAVING SUM(p.amount) > o.total
)
SELECT * FROM exceptions
UNION ALL SELECT NULL, NULL, 0, 0 WHERE NOT EXISTS (SELECT 1 FROM exceptions);`),
  project('stock-days', '估算库存覆盖天数', '库存分析',
    '以 2026 年 1 月已付款商品的日均销量为基准，用当前库存估算可售天数。每种商品输出 id、days_left，保留 1 位小数，1 月无销量时为 NULL。',
    '1 月共 31 天，可直接用库存乘 31.0 再除以当月销量。保留无销量和零库存商品。',
    `WITH sales AS (
  SELECT i.product_id, SUM(i.qty) AS units
  FROM order_items i JOIN orders o ON o.id = i.order_id
  WHERE o.status = 'paid' AND o.ordered_on LIKE '2026-01-%'
  GROUP BY i.product_id
)
SELECT p.id, ROUND(p.stock * 31.0 / NULLIF(s.units, 0), 1) AS days_left
FROM products p LEFT JOIN sales s ON s.product_id = p.id;`),
  project('refund-rate', '按商品计算退款率', '售后分析',
    '按商品计算退款订单数占已付款及已退款订单总笔数的百分数（保留 2 位小数）。列出分母大于 0 的 product_id、refund_pct，按退款率降序、同率按商品号升序。',
    '仅保留 paid 和 refunded。同一订单中每种商品只有一行，分母按订单数而非件数统计。',
    `SELECT i.product_id,
       ROUND(100.0 * COUNT(*) FILTER (WHERE o.status = 'refunded') / COUNT(*), 2) AS refund_pct
FROM order_items i JOIN orders o ON o.id = i.order_id
WHERE o.status IN ('paid', 'refunded')
GROUP BY i.product_id ORDER BY refund_pct DESC, i.product_id;`, true),
  project('cursor', '使用订单游标翻页', '键集分页',
    '订单按日期、订单号均降序展示，状态不限。上一页末行是 2026-03-02 的 111 号订单。取下一页最多 4 行，依展示顺序输出 id、ordered_on、total。不要重复末行。',
    '用行值比较匹配比上一页末尾小的组合键，同日编号较小的订单也要保留。',
    `SELECT id, ordered_on, total FROM orders
WHERE (ordered_on, id) < ('2026-03-02', 111)
ORDER BY ordered_on DESC, id DESC LIMIT 4;`, true),
];
