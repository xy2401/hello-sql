import { task, type Exercise } from './exerciseTask';

const basic = task('基础');
export const basicTasks: Exercise[] = [
  basic('city-count', '城市分布', '分组',
    '按城市统计客户数，排除城市为 NULL 的客户。输出 city、customers_count。',
    '先用 WHERE 排除未登记的城市，再分组计数。',
    `SELECT city, COUNT(*) AS customers_count
FROM customers
WHERE city IS NOT NULL
GROUP BY city;`),
  basic('repeat-buyers', '识别复购客户', '分组过滤',
    '仅统计已付款订单，找出至少下过两笔已付款订单的客户。输出 customer_id、order_count。',
    'WHERE 过滤订单状态，HAVING 过滤聚合后的客户。',
    `SELECT customer_id, COUNT(*) AS order_count
FROM orders WHERE status = 'paid'
GROUP BY customer_id HAVING COUNT(*) >= 2;`),
  basic('customer-orders', '保留零订单客户', '左连接',
    '按客户统计已付款订单数。没有已付款订单的客户显示 0，输出客户 id、name、paid_count。',
    '把状态条件放进 ON。COUNT(o.id) 不会统计左连接补出的空值。',
    `SELECT c.id, c.name, COUNT(o.id) AS paid_count
FROM customers c LEFT JOIN orders o
  ON o.customer_id = c.id AND o.status = 'paid'
GROUP BY c.id, c.name;`),
  basic('paid-items', '商品销量', '多表连接',
    '列出有成功销售的商品 id、name 和累计销量 units，按销量降序、商品 id 升序排列。',
    '通过 order_items 关联 orders 与 products。销量是件数之和，不能直接数行。',
    `SELECT p.id, p.name, SUM(i.qty) AS units
FROM products p
JOIN order_items i ON i.product_id = p.id
JOIN orders o ON o.id = i.order_id
WHERE o.status = 'paid'
GROUP BY p.id, p.name
ORDER BY units DESC, p.id;`, true),
  basic('monthly-sales', '月度销售额', '日期聚合',
    '按下单月汇总已付款订单金额。输出月份 month（YYYY-MM）和金额 sales（分），按月份升序。只列有销售的月份。',
    "SQLite 可用 strftime('%Y-%m', ordered_on) 提取年月。",
    `SELECT strftime('%Y-%m', ordered_on) AS month, SUM(total) AS sales
FROM orders WHERE status = 'paid'
GROUP BY month ORDER BY month;`, true),
  basic('channels', '支付渠道使用次数', '条件聚合',
    '按渠道统计成功与失败的支付尝试次数（不看订单最终状态），输出 channel、successes、failures。',
    '一笔订单可以有多次尝试。用 FILTER 条件计数能保留只有一种结果的渠道。',
    `SELECT channel,
       COUNT(*) FILTER (WHERE status = 'success') AS successes,
       COUNT(*) FILTER (WHERE status = 'failed') AS failures
FROM payments GROUP BY channel;`),
  basic('order-summary', '成交概况', '整体汇总',
    '将所有已付款订单汇成一行，输出订单数 orders_count、不同购买人数 buyers 和平均每单金额 avg_total（分，四舍五入到两位小数）。',
    '同一位客户可以重复下单。用 COUNT(DISTINCT customer_id) 统计人数。',
    `SELECT COUNT(*) AS orders_count, COUNT(DISTINCT customer_id) AS buyers,
       ROUND(AVG(total), 2) AS avg_total
FROM orders WHERE status = 'paid';`),
  basic('price-range', '分类价格带', '最大值与最小值',
    '按品类列出最低价、最高价及两者差值，含缺货商品。输出 category、low、high、spread，金额单位为分。',
    'MIN 和 MAX 都以 category 为分组范围。同层表达式不要直接引用刚起的别名。',
    `SELECT category, MIN(price) AS low, MAX(price) AS high,
       MAX(price) - MIN(price) AS spread
FROM products GROUP BY category;`),
  basic('category-stock', '分类库存盘点', '聚合表达式',
    '每个品类输出 category、库存件数 units、按当前标价计算的库存总货值 value_cents（分）。按货值降序，同额按品类升序。',
    '每种商品的单价不同，要先在行内相乘，再对乘积求和。',
    `SELECT category, SUM(stock) AS units, SUM(price * stock) AS value_cents
FROM products GROUP BY category ORDER BY value_cents DESC, category;`, true),
  basic('weighted-price', '按件计算成交均价', '加权平均',
    '按商品分类求已付款订单中每件商品的平均成交单价，结果以分计、四舍五入到两位小数。输出 category、avg_price，仅列售出过的分类。',
    '明细总金额除以总件数。AVG(unit_price) 给每行相同权重，不能反映购买件数。',
    `SELECT p.category, ROUND(1.0 * SUM(i.qty * i.unit_price) / SUM(i.qty), 2) AS avg_price
FROM order_items i
JOIN products p ON p.id = i.product_id
JOIN orders o ON o.id = i.order_id
WHERE o.status = 'paid' GROUP BY p.category;`),
  basic('missing-payment', '没有支付尝试的订单', '空匹配',
    '列出完全没有支付记录的订单 id、status，支付失败也算有尝试。',
    '左连接所有支付记录，在 WHERE 中筛选右侧主键为空的行。',
    `SELECT o.id, o.status FROM orders o
LEFT JOIN payments p ON p.order_id = o.id
WHERE p.id IS NULL;`),
  basic('paid-refund', '追回退款前的成功付款', '状态区分',
    '按退款订单汇总退款前的成功支付额，输出订单 id、received（分）。仅列有成功支付的退款订单。',
    'orders.status 是订单当前状态，payments.status 是一次支付的结果。两个表都使用别名。',
    `SELECT o.id, SUM(p.amount) AS received
FROM orders o JOIN payments p ON p.order_id = o.id
WHERE o.status = 'refunded' AND p.status = 'success'
GROUP BY o.id;`),
  basic('first-purchase-delay', '注册到首购', '日期差',
    '为每位有已付款订单的客户计算注册日至首笔已付款订单相隔的日数，输出客户 id、elapsed_days。',
    '取 MIN(ordered_on) 得到首购日期，用 julianday 数值相减可跨月计算。',
    `SELECT c.id, julianday(MIN(o.ordered_on)) - julianday(c.joined_on) AS elapsed_days
FROM customers c JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'paid' GROUP BY c.id, c.joined_on;`),
  basic('city-pairs', '同城客户组合', '自连接',
    '在已知城市相同的客户中生成不重复的两人组合。输出 city、较小客户号 first_id、较大客户号 second_id。',
    '一张表引用两次。a.id < b.id 同时排除自己和交换顺序后的组合。',
    `SELECT a.city, a.id AS first_id, b.id AS second_id
FROM customers a JOIN customers b ON a.city = b.city AND a.id < b.id;`),
  basic('multi-lines', '多品种订单', '行与件数',
    '状态不限。仅列包含至少两种商品的订单，输出 order_id、商品种类数 kinds、总件数 units。',
    '每条明细的复合主键为订单号和商品号，所以 COUNT(*) 就能统计种类。',
    `SELECT order_id, COUNT(*) AS kinds, SUM(qty) AS units
FROM order_items GROUP BY order_id HAVING COUNT(*) >= 2;`),
  basic('one-kind', '单品多件订单', '复合分组条件',
    '找出仅含一种商品但总件数不少于 2 的订单，状态不限。输出 order_id、product_id、units。',
    '先确认组内只有一种商品，再用 MIN(product_id) 投影唯一的商品号。',
    `SELECT order_id, MIN(product_id) AS product_id, SUM(qty) AS units
FROM order_items GROUP BY order_id
HAVING COUNT(*) = 1 AND SUM(qty) >= 2;`),
  basic('city-categories', '规划投放组合', '笛卡尔积',
    '所有已登记的不同城市和所有不同商品分类两两配对，输出 city、category，每个组合只出现一次。',
    '城市和分类分别去重，再用 CROSS JOIN 得到所有组合。',
    `SELECT city, category
FROM (SELECT DISTINCT city FROM customers WHERE city IS NOT NULL)
CROSS JOIN (SELECT DISTINCT category FROM products);`),
  basic('city-sales', '按客户城市归属销售额', '维度汇总',
    '找出产生已付款订单的城市，将 NULL 城市统一归为“未知”。输出 city、总金额 sales（分）、不同购买人数 buyers。',
    '先关联客户再汇总。为便于迁移，可以让 GROUP BY 和 SELECT 使用相同的城市表达式。',
    `SELECT COALESCE(c.city, '未知') AS city, SUM(o.total) AS sales,
       COUNT(DISTINCT c.id) AS buyers
FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid' GROUP BY COALESCE(c.city, '未知');`),
  basic('category-buyers', '品类覆盖人数', '多表去重',
    '按商品分类统计至少一次买过该类商品的不同客户数。只考虑已付款订单，输出有销售的 category 和 buyers。',
    '明细行数、商品种类数和购买人数通常不同。按订单中的客户号去重。',
    `SELECT p.category, COUNT(DISTINCT o.customer_id) AS buyers
FROM products p JOIN order_items i ON i.product_id = p.id
JOIN orders o ON o.id = i.order_id
WHERE o.status = 'paid' GROUP BY p.category;`),
  basic('daily-peak', '订单最集中的三天', '分组排序',
    '按下单量从高到低找出有订单的前三天，状态不限，同量时较早日期优先。输出 ordered_on、order_count。',
    '先分组，再按计数和日期排序，最后取三行。',
    `SELECT ordered_on, COUNT(*) AS order_count FROM orders
GROUP BY ordered_on ORDER BY order_count DESC, ordered_on LIMIT 3;`, true),
  basic('retry-paid', '有失败也有成功的订单', '多条件计数',
    '列出同时出现过失败、成功两种支付状态的 order_id，每笔订单只出现一次。',
    '表约束只允许两种状态，因此状态的不同值数量恰好为二即可。',
    `SELECT order_id FROM payments
GROUP BY order_id HAVING COUNT(DISTINCT status) = 2;`),
  basic('channel-reach', '渠道客户覆盖', '支付去重',
    '对每个产生成功付款的渠道，统计至少用该渠道成功付款一次的不同客户数。退款订单也算。输出 channel、customers_count。',
    '通过 order_id 找出支付所属的客户，用支付状态筛选，不筛订单状态。',
    `SELECT p.channel, COUNT(DISTINCT o.customer_id) AS customers_count
FROM payments p JOIN orders o ON o.id = p.order_id
WHERE p.status = 'success' GROUP BY p.channel;`),
  basic('paid-percent', '付款订单占比', '百分比',
    '按客户计算当前已付款笔数占其所有订单的百分数，四舍五入到一位小数。无订单的客户比例为 NULL。输出客户 id、paid_pct。',
    '以客户为主表，分母用 COUNT(o.id)。NULLIF 使分母为零时返回 NULL。',
    `SELECT c.id,
       ROUND(100.0 * COUNT(*) FILTER (WHERE o.status = 'paid') / NULLIF(COUNT(o.id), 0), 1) AS paid_pct
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id;`),
  basic('product-totals', '商品订单与单笔峰值', '聚合粒度',
    '对出现在任何订单中的每种商品，统计涉及的订单数和单笔最大件数。输出 product_id、orders_count、max_qty。',
    '同一订单中一种商品最多一条明细。用 MAX(qty) 找单笔峰值。',
    `SELECT product_id, COUNT(*) AS orders_count, MAX(qty) AS max_qty
FROM order_items GROUP BY product_id;`),
  basic('shop-days', '下单活动跨度', '日期去重',
    '每位下过单的客户输出 customer_id、最早下单日 first_day、最晚下单日 last_day 和不同下单日数 active_days，状态不限。',
    'ISO 日期可以直接比较大小，同一天下多单仍算一天。',
    `SELECT customer_id, MIN(ordered_on) AS first_day, MAX(ordered_on) AS last_day,
       COUNT(DISTINCT ordered_on) AS active_days
FROM orders GROUP BY customer_id;`),
];
