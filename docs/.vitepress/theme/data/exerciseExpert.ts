import { task, type Exercise } from './exerciseTask';

const expert = task('高级');
export const expertTasks: Exercise[] = [
  expert('calendar', '补齐空白日期', '递归 CTE',
    '按升序列出 2026-03-01 至 03-07 每天的已付款订单数，含两端和零单日。输出 day、paid_count。',
    '用递归 CTE 每次推进一天，日历左连接订单时把状态条件放进 ON。',
    `WITH RECURSIVE calendar(day) AS (
  SELECT '2026-03-01'
  UNION ALL
  SELECT date(day, '+1 day') FROM calendar WHERE day < '2026-03-07'
)
SELECT day, COUNT(o.id) AS paid_count
FROM calendar LEFT JOIN orders o ON o.ordered_on = day AND o.status = 'paid'
GROUP BY day ORDER BY day;`, true),
  expert('price-tiers', '分类前两档', '并列排名',
    '每个分类保留价格最高的两个不同价位，价格相同的商品同时入选。输出 category、id、price、tier。',
    'DENSE_RANK 排名不留空档。将 id 加入窗口排序会打破同价并列。',
    `WITH tiers AS (
  SELECT category, id, price,
         DENSE_RANK() OVER (PARTITION BY category ORDER BY price DESC) AS tier
  FROM products
)
SELECT * FROM tiers WHERE tier <= 2;`),
  expert('safe-stock', '有条件扣库存', '条件更新',
    '为每种咖啡类商品预留 6 件。仅对库存足够的行扣减，库存不足时保留原值。提交一条 UPDATE。',
    '同一条语句完成条件判断和扣减。无需追加 SELECT，判题会读取商品表。',
    `UPDATE products SET stock = stock - 6
WHERE category = '咖啡' AND stock >= 6;`, false, 'products'),
  expert('cancel-stale', '关闭超期订单', '状态更新',
    '将 2026-03-01 之前仍为 pending 的订单改为 cancelled。保留其他订单的状态，提交一条 UPDATE。',
    '使用严格小于比较 ISO 日期，同时限制原状态。',
    `UPDATE orders SET status = 'cancelled'
WHERE status = 'pending' AND ordered_on < '2026-03-01';`, false, 'orders'),
  expert('retry-product', '重复到货同步', 'UPSERT',
    '同步 15 号商品“圆珠笔”，分类“文具”，标价 600 分，库存 20。已存在时仅将库存设置为 20。提交一条 INSERT，重复同步不应累加库存。',
    '使用 ON CONFLICT(id) DO UPDATE，从 excluded 取本次提交的库存。',
    `INSERT INTO products(id, name, category, price, stock)
VALUES (15, '圆珠笔', '文具', 600, 20)
ON CONFLICT(id) DO UPDATE SET stock = excluded.stock;`, false, 'products', true),
  expert('discard-failed', '清理失败尝试', '条件删除',
    '只删除同一订单已有成功支付的失败尝试。没有支付成功的订单需要保留失败记录。提交一条 DELETE。',
    '先判断当前记录失败，再用 EXISTS 查找属于同一笔订单的成功尝试。',
    `DELETE FROM payments AS p
WHERE p.status = 'failed' AND EXISTS (
  SELECT 1 FROM payments s WHERE s.order_id = p.order_id AND s.status = 'success'
);`, false, 'payments'),
  expert('median', '计算订单金额中位数', '奇偶样本',
    '求所有已付款订单金额的中位数，输出 median_cents。奇数笔取中间值，偶数笔取中间两个数的平均值。',
    '用 ROW_NUMBER 和 COUNT OVER 得到行号、总数。SQLite 的整数除法可以定位中间的两个位置。',
    `WITH numbered AS (
  SELECT total, ROW_NUMBER() OVER (ORDER BY total, id) AS n, COUNT(*) OVER () AS amount
  FROM orders WHERE status = 'paid'
)
SELECT AVG(total) AS median_cents FROM numbered
WHERE n IN ((amount + 1) / 2, (amount + 2) / 2);`),
  expert('week-range', '滚动七天成交', '时间窗口',
    '每个有销售的日期，计算当天及此前 6 个自然日的已付款总额。按日期升序输出 ordered_on、sales_7d（分）。',
    '先按天汇总。把日期变成儒略日数，再用 RANGE 按天数取窗口，可以跨过空白日。',
    `WITH days AS (
  SELECT ordered_on, SUM(total) AS amount FROM orders
  WHERE status = 'paid' GROUP BY ordered_on
)
SELECT ordered_on, SUM(amount) OVER (
  ORDER BY julianday(ordered_on) RANGE BETWEEN 6 PRECEDING AND CURRENT ROW
) AS sales_7d
FROM days ORDER BY ordered_on;`, true),
  expert('months-zero', '补全月份销售额', '生成序列',
    '从首笔到末笔已付款订单所在月份，按月份连续输出 month（YYYY-MM）、sales（分）。无销售月份也要返回一行 0，按月升序。',
    '用最早和最晚下单日确定动态边界。递归每月前进一次，将汇总结果与日历左连接。',
    `WITH RECURSIVE sales AS (
  SELECT date(ordered_on, 'start of month') AS dt, SUM(total) AS amount
  FROM orders WHERE status = 'paid' GROUP BY dt
), months(day) AS (
  SELECT MIN(dt) FROM sales
  UNION ALL
  SELECT date(day, '+1 month') FROM months WHERE day < (SELECT MAX(dt) FROM sales)
)
SELECT substr(day, 1, 7) AS month, COALESCE(amount, 0) AS sales
FROM months LEFT JOIN sales ON day = dt ORDER BY day;`, true),
  expert('contains-all', '买齐全部文具', '关系除法',
    '从所有客户中找出买过每一种文具的人，缺货文具也要计入。可分多次购买，仅统计已付款订单。输出客户 id。',
    '把“每种都买过”理解为“不存在一种没有买过的文具”。内层查询同时关联客户与商品。',
    `SELECT c.id FROM customers c WHERE NOT EXISTS (
  SELECT 1 FROM products p WHERE p.category = '文具' AND NOT EXISTS (
    SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
    WHERE o.customer_id = c.id AND o.status = 'paid' AND i.product_id = p.id
  )
);`),
  expert('islands', '识别连续成交日期', '连续区间',
    '将有已付款订单的连续自然日合并成区间，单日也保留。按开始日期升序输出 first_day、last_day、day_count。',
    '同一天先去重，连续日期的儒略日数减连续行号得到同一个分组键。',
    `WITH days AS (
  SELECT DISTINCT ordered_on FROM orders WHERE status = 'paid'
), groups_of_days AS (
  SELECT ordered_on, julianday(ordered_on) - ROW_NUMBER() OVER (ORDER BY ordered_on) AS grp
  FROM days
)
SELECT MIN(ordered_on) AS first_day, MAX(ordered_on) AS last_day, COUNT(*) AS day_count
FROM groups_of_days GROUP BY grp ORDER BY first_day;`, true),
  expert('json-lines', '商品清单转 JSON', 'JSON 聚合',
    '为每笔有明细的订单生成紧凑 JSON 数字数组，数组内为按升序排列的商品号，如 [1,6]。输出 order_id、product_ids，状态不限。',
    'json_group_array 接受聚合内的 ORDER BY。商品号保留整数类型，否则数组里会出现带引号的文本。',
    `SELECT order_id, json_group_array(product_id ORDER BY product_id) AS product_ids
FROM order_items GROUP BY order_id;`),
  expert('stock-return', '退货回补库存', '相关更新',
    '只针对已退款订单，将每种商品的累计退货数量加回当前库存。订单状态 refunded 表示整单退货。提交一条 UPDATE。',
    '按商品关联退款明细并汇总件数。没有退货的商品用 COALESCE 将空和转换为 0。',
    `UPDATE products AS p SET stock = stock + COALESCE((
  SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id = i.order_id
  WHERE o.status = 'refunded' AND i.product_id = p.id
), 0);`, false, 'products'),
  expert('repricing', '按库存调整价格', '批量更新',
    '仅更新库存大于零的商品。库存达到 10 件的商品按 9 折，其他有货商品按 95 折。四舍五入到分，保留整数。提交一条 UPDATE。',
    '将 CASE 写在更新表达式中，使用 WHERE 保护缺货商品的原价。',
    `UPDATE products
SET price = ROUND(price * CASE WHEN stock >= 10 THEN 0.90 ELSE 0.95 END)
WHERE stock > 0;`, false, 'products'),
  expert('pareto', '达到销售目标的最少订单', '累计阈值',
    '按已付款金额降序、同额按订单号升序，依次取单直到合计达到全部已付款金额的 80%。保留首次达到目标的那笔，按取单顺序输出 id、total。',
    '判断加入当前笔之前是否仍未达到阈值。累计金额减当前金额就是前面所有订单之和。',
    `WITH ranked AS (
  SELECT id, total, SUM(total) OVER () AS gross,
         SUM(total) OVER (ORDER BY total DESC, id ROWS UNBOUNDED PRECEDING) AS running
  FROM orders WHERE status = 'paid'
)
SELECT id, total FROM ranked WHERE (running - total) * 5 < gross * 4
ORDER BY total DESC, id;`, true),
];
