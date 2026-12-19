import { task, type Exercise } from './exerciseTask';

const advanced = task('进阶');
export const advancedTasks: Exercise[] = [
  advanced('private-average', '高于个人平均的订单', '分区平均',
    '找出金额严格超过该客户个人已付款订单均额的已付款订单。输出 customer_id、id、total。',
    '先在窗口中按客户分区计算平均值，再在外层筛选高于均额的行。',
    `WITH sales AS (
  SELECT *, AVG(total) OVER (PARTITION BY customer_id) AS mean
  FROM orders WHERE status = 'paid'
)
SELECT customer_id, id, total FROM sales WHERE total > mean;`),
  advanced('rolling-orders', '三笔移动均额', '滑动窗口',
    '按下单日期、订单号升序，对已付款订单计算当前和前两笔的均额，不足三笔时按已有笔数。输出 id、avg3（分，保留两位小数），按计算顺序排列。',
    '使用 ROWS BETWEEN 2 PRECEDING AND CURRENT ROW 明确指定按行滑动。',
    `SELECT id, ROUND(AVG(total) OVER (
  ORDER BY ordered_on, id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
), 2) AS avg3
FROM orders WHERE status = 'paid' ORDER BY ordered_on, id;`, true),
  advanced('next-order', '下一单是否取消', '向后查看',
    '按客户、下单日和订单号升序，找出同一客户下一笔订单状态为 cancelled 的当前订单。输出 customer_id、当前 id、下一笔 next_id。',
    '在同一窗口分别用 LEAD 取下一笔状态和订单号。筛选状态要在窗口运算之后。',
    `WITH timeline AS (
  SELECT customer_id, id, LEAD(id) OVER w AS next_id, LEAD(status) OVER w AS next_status
  FROM orders WINDOW w AS (PARTITION BY customer_id ORDER BY ordered_on, id)
)
SELECT customer_id, id, next_id FROM timeline WHERE next_status = 'cancelled';`),
  advanced('spending-rank', '消费榜的并列名次', '排名',
    '按已付款订单金额从高到低统计每笔订单名次。金额相同时并列，下一名跳过并列占用的位置。输出 id、total、place，名次和订单号均升序。',
    '窗口中的 RANK 按金额排名，外层 ORDER BY 决定同分订单的展示顺序。',
    `SELECT id, total, RANK() OVER (ORDER BY total DESC) AS place
FROM orders WHERE status = 'paid' ORDER BY place, id;`, true),
  advanced('jan-only', '一月购买但次月未买', '集合差集',
    '列出在 2026 年 1 月购买过、该年 2 月没有购买的客户。仅统计已付款订单，每人只输出一次 customer_id。',
    '从一月份购买者集合中用 EXCEPT 去除二月份的购买者。',
    `SELECT customer_id FROM orders WHERE status = 'paid' AND ordered_on LIKE '2026-01-%'
EXCEPT
SELECT customer_id FROM orders WHERE status = 'paid' AND ordered_on LIKE '2026-02-%';`),
  advanced('events', '注册和下单事件流', '合并事件',
    '每个客户注册和每笔订单各输出一行 customer_id、day、kind。注册记 signup，下单记 order，重复事件保留。按日期、客户号、事件名均升序。',
    'UNION ALL 允许同一天出现两条完全相同的下单事件。',
    `SELECT id AS customer_id, joined_on AS day, 'signup' AS kind FROM customers
UNION ALL
SELECT customer_id, ordered_on, 'order' FROM orders
ORDER BY day, customer_id, kind;`, true),
  advanced('city-champions', '各城市消费冠军', '先汇总后排名',
    '仅考虑城市已知、有已付款订单的客户，找出各城市消费总额最高的所有并列客户。输出 city、customer_id、sales（分）。',
    '先把订单按人汇总，再在城市内排名。排名使用的是每个人的销售额合计。',
    `WITH leaderboard AS (
  SELECT c.city, o.customer_id, SUM(o.total) AS sales,
         RANK() OVER (PARTITION BY c.city ORDER BY SUM(o.total) DESC) AS place
  FROM orders o JOIN customers c ON c.id = o.customer_id
  WHERE o.status = 'paid' AND c.city IS NOT NULL
  GROUP BY c.city, o.customer_id
)
SELECT city, customer_id, sales FROM leaderboard WHERE place = 1;`),
  advanced('status-pivot', '按客户展开订单状态', '行转列',
    '每位下过单的客户输出一行 customer_id、paid、pending、cancelled、refunded。后四列是各状态笔数，未出现的状态填 0。',
    '为不同状态分别写条件聚合，只有 customer_id 放在 GROUP BY 中。',
    `SELECT customer_id,
       COUNT(*) FILTER (WHERE status = 'paid') AS paid,
       COUNT(*) FILTER (WHERE status = 'pending') AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
       COUNT(*) FILTER (WHERE status = 'refunded') AS refunded
FROM orders GROUP BY customer_id;`),
  advanced('last-touch', '未下单客户排在末尾', '空值排序',
    '输出每位客户的 id 和最近下单日期 last_day，状态不限。日期从早到晚，无订单者排最后，同日和空值按客户号升序。',
    '左连接保留无订单者，MAX 忽略空值，NULLS LAST 令空日期排到最后。',
    `SELECT c.id, MAX(o.ordered_on) AS last_day
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id ORDER BY last_day NULLS LAST, c.id;`, true),
  advanced('monthly-running', '月内累计成交', '分区累计',
    '逐笔计算已付款订单的月内累计销售额，进入新月份重新开始。输出 id、month_sales，按下单日和 id 升序。',
    '按年月分区并指定稳定的行顺序，相同日期按 id 逐笔累计。',
    `SELECT id, SUM(total) OVER (
  PARTITION BY substr(ordered_on, 1, 7) ORDER BY ordered_on, id ROWS UNBOUNDED PRECEDING
) AS month_sales
FROM orders WHERE status = 'paid' ORDER BY ordered_on, id;`, true),
  advanced('bands', '按金额分配抽检组', '等频分组',
    '将已付款订单按金额降序、同额按 id 升序均分成 3 个抽检组，余数优先分给编号较小的组。输出 id、batch，按分配顺序排列。',
    'NTILE 将有序行分入编号从 1 开始的桶，组间人数差最多 1。',
    `SELECT id, NTILE(3) OVER (ORDER BY total DESC, id) AS batch
FROM orders WHERE status = 'paid' ORDER BY total DESC, id;`, true),
  advanced('multi-month', '跨三个自然月活跃', '月份去重',
    '找出至少在三个不同自然月有已付款订单的客户。输出 customer_id、购买月份数 months_active。月份可以不连续。',
    '先将日期截为 YYYY-MM，再在每位客户内部去重。',
    `SELECT customer_id, COUNT(DISTINCT substr(ordered_on, 1, 7)) AS months_active
FROM orders WHERE status = 'paid'
GROUP BY customer_id HAVING COUNT(DISTINCT substr(ordered_on, 1, 7)) >= 3;`),
  advanced('repeat-products', '同一客户重复购买的商品', '复合分组',
    '找出同一客户在至少两笔已付款订单中购买过的同一种商品。输出 customer_id、product_id、订单笔数 purchases。',
    '先按客户号与商品号分组，再数不同订单号。一次多买几件不能算复购。',
    `SELECT o.customer_id, i.product_id, COUNT(DISTINCT o.id) AS purchases
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.status = 'paid'
GROUP BY o.customer_id, i.product_id HAVING COUNT(DISTINCT o.id) >= 2;`),
  advanced('clean-payments', '没有失败重试的付款', '存在性判断',
    '找出支付尝试中至少有一次成功且没有任何失败的订单 id，订单最终状态不限。',
    'EXISTS 和 NOT EXISTS 可以分别判断成功和失败，避免无支付记录的订单误入。',
    `SELECT o.id FROM orders o
WHERE EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status = 'success')
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status = 'failed');`),
  advanced('same-day', '同一天的不同买家', '去重组合',
    '按日期列出同一天有已付款订单的不同客户对。输出 ordered_on、较小客户号 a、较大客户号 b。每一天每对客户只出现一次。',
    '先取不重复的日期和客户组合，再做等日期的自连接。',
    `WITH buyers AS (
  SELECT DISTINCT ordered_on, customer_id FROM orders WHERE status = 'paid'
)
SELECT x.ordered_on, x.customer_id AS a, y.customer_id AS b
FROM buyers x JOIN buyers y ON x.ordered_on = y.ordered_on AND x.customer_id < y.customer_id;`),
  advanced('new-season', '首购月份分布', '两次分组',
    '按首笔已付款订单的月份统计首次购买人数。输出 month（YYYY-MM）、new_buyers，按月升序，仅列有首购的月份。',
    '先按客户取最早已付款日期，再根据日期所在年月重新分组。',
    `WITH firsts AS (
  SELECT customer_id, MIN(ordered_on) AS first_day
  FROM orders WHERE status = 'paid' GROUP BY customer_id
)
SELECT substr(first_day, 1, 7) AS month, COUNT(*) AS new_buyers
FROM firsts GROUP BY month ORDER BY month;`, true),
  advanced('only-one-category', '只买过一个品类', '分类去重',
    '找出所有已付款明细只覆盖一个商品分类的客户。输出 customer_id、category。无购买记录的客户排除。',
    '先将订单、明细和商品关联，再判断每位客户涉及几个不同分类。',
    `SELECT o.customer_id, MIN(p.category) AS category
FROM orders o JOIN order_items i ON i.order_id = o.id
JOIN products p ON p.id = i.product_id
WHERE o.status = 'paid' GROUP BY o.customer_id HAVING COUNT(DISTINCT p.category) = 1;`),
  advanced('month-finish', '标出月末最后订单', '完整窗口帧',
    '为每笔已付款订单附上当月最后一笔已付款订单号，按日期判定末笔，同日取较大编号。输出 id、last_id。',
    'LAST_VALUE 的默认帧可能只到当前行。将窗口右边界指定为 UNBOUNDED FOLLOWING。',
    `SELECT id, LAST_VALUE(id) OVER (
  PARTITION BY substr(ordered_on, 1, 7) ORDER BY ordered_on, id
  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
) AS last_id FROM orders WHERE status = 'paid';`),
  advanced('sale-shares', '单笔在客户总消费中占比', '窗口占比',
    '针对每笔已付款订单，计算其在该客户已付款订单金额合计中的百分数。输出 id、share_pct，保留两位小数，分母为零时返回 NULL。',
    'SUM OVER 按客户分区但不排序，整组总额在每一行可见。',
    `SELECT id, ROUND(100.0 * total /
       NULLIF(SUM(total) OVER (PARTITION BY customer_id), 0), 2) AS share_pct
FROM orders WHERE status = 'paid';`),
  advanced('never-bought', '无人购买的商品', '反连接',
    '找出从未出现在已付款订单中的商品，输出 id、name。取消、待付、退款不计销量。',
    'NOT EXISTS 子查询应当同时匹配当前商品和已付款状态。',
    `SELECT p.id, p.name FROM products p
WHERE NOT EXISTS (
  SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
  WHERE i.product_id = p.id AND o.status = 'paid'
);`),
  advanced('above-average', '高于本类均价', '相关子查询',
    '列出价格严格高于本分类平均价格的商品，输出 id、category、price。',
    '给内外两个 products 起不同别名，子查询在当前分类内求 AVG。',
    `SELECT p.id, p.category, p.price FROM products p
WHERE p.price > (
  SELECT AVG(q.price) FROM products q WHERE q.category = p.category
);`),
  advanced('latest-order', '客户最近一单', '分组取首行',
    '每位下过单的客户只取最近一单，状态不限。同一天取 id 较大的那笔。输出 customer_id、id、ordered_on。',
    '分区排序并编号，在外层查询中筛选 rn = 1。不要单独取两个 MAX。',
    `WITH ranked AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY customer_id ORDER BY ordered_on DESC, id DESC
  ) AS rn FROM orders
)
SELECT customer_id, id, ordered_on FROM ranked WHERE rn = 1;`),
  advanced('running-sales', '每日累计销售额', '窗口帧',
    '汇总每个有销售的日期，从第一天累加到当天。按日期升序输出 ordered_on、daily、running，金额均为分。',
    '先将订单聚合到每天一行，再用 SUM OVER 计算累计值。',
    `WITH days AS (
  SELECT ordered_on, SUM(total) AS daily
  FROM orders WHERE status = 'paid' GROUP BY ordered_on
)
SELECT ordered_on, daily,
       SUM(daily) OVER (ORDER BY ordered_on ROWS UNBOUNDED PRECEDING) AS running
FROM days ORDER BY ordered_on;`, true),
  advanced('paid-both', '跨月购买', '集合运算',
    '找出 2026 年 1 月与 2 月都至少有一笔已付款订单的客户，每人仅输出一次 customer_id。',
    '分别取两个月的客户集合，INTERSECT 自动去重。',
    `SELECT customer_id FROM orders
WHERE status = 'paid' AND ordered_on LIKE '2026-01-%'
INTERSECT
SELECT customer_id FROM orders
WHERE status = 'paid' AND ordered_on LIKE '2026-02-%';`),
  advanced('purchase-gap', '复购间隔', '相邻行',
    '对每位客户的已付款订单，按下单日、订单号升序计算距上次购买的天数。首单间隔保留 NULL。输出 customer_id、id、gap_days。',
    '先过滤付款状态，再用 LAG 找前一次购买日，julianday 的差值表示天数。',
    `SELECT customer_id, id,
       julianday(ordered_on) - julianday(LAG(ordered_on) OVER (
         PARTITION BY customer_id ORDER BY ordered_on, id
       )) AS gap_days
FROM orders WHERE status = 'paid';`),
];
