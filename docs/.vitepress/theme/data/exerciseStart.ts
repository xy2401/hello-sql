import { task, type Exercise } from './exerciseTask';

const start = task('入门');
export const startTasks: Exercise[] = [
  start('first-order', '找到第一笔订单', '排序取首行',
    '取下单日期最早的一笔订单，输出 id、ordered_on、total。同一天按较小的订单号优先。',
    '用 ORDER BY 同时指定日期和订单号，再用 LIMIT 限制行数。',
    `SELECT id, ordered_on, total
FROM orders
ORDER BY ordered_on, id
LIMIT 1;`),
  start('pending', '待付款清单', '条件查询',
    '列出所有待付款订单的 id、customer_id、total。待付款状态为 pending。',
    "用单引号表示文本。订单状态在 orders 表中。",
    `SELECT id, customer_id, total
FROM orders WHERE status = 'pending';`),
  start('restock', '低库存预警', '范围筛选',
    '找出库存为 1 到 5 件（含两端）的商品，按库存从少到多、同库存按 id 升序输出 id、name、stock。',
    'BETWEEN 包含区间两端，缺货商品不在此次清单中。',
    `SELECT id, name, stock
FROM products WHERE stock BETWEEN 1 AND 5
ORDER BY stock, id;`, true),
  start('missing-city', '补齐客户城市', '空值',
    '输出所有客户的 id 和 city。尚未填写城市时将其显示为“未知”。',
    'COALESCE 返回第一个非 NULL 的参数。用 AS 保持输出列名。',
    `SELECT id, COALESCE(city, '未知') AS city
FROM customers;`),
  start('coffee', '商品关键词', '模糊查询',
    '找出名称中包含“咖啡”两个连续字的商品，输出 id、name。请按商品名匹配，不按分类匹配。',
    'LIKE 的 % 可以匹配零个或多个字符。关键词前后都可能有别的字。',
    `SELECT id, name FROM products
WHERE name LIKE '%咖啡%';`),
  start('stock-value', '库存货值', '表达式',
    '计算每种有库存商品按现价售完的金额，换算成元，输出 name 和 yuan。',
    'price 单位为分。除以 100.0 可以保留小数。',
    `SELECT name, price * stock / 100.0 AS yuan
FROM products WHERE stock > 0;`),
  start('city-list', '配送城市名录', '去重',
    '输出已经登记的客户城市 city，每座城市只列一次，忽略 NULL。',
    'DISTINCT 作用于所有选择的列，所以只选 city。',
    `SELECT DISTINCT city FROM customers WHERE city IS NOT NULL;`),
  start('city-reminder', '地址待完善名单', '空值判断',
    '找出城市信息为 NULL 的客户，输出 id、name。保留原始记录，不修改客户表。',
    '比较值是否为空用 IS NULL。和 NULL 做等号比较不产生真值。',
    `SELECT id, name FROM customers WHERE city IS NULL;`),
  start('shelf', '小件货架', '组合条件',
    '找出文具或日用类中有库存且价格不超过 5000 分的商品，输出 id、name、price。',
    '用 IN 列出两个分类，再分别限制价格和库存，避免 AND 与 OR 优先级问题。',
    `SELECT id, name, price FROM products
WHERE category IN ('文具', '日用') AND price <= 5000 AND stock > 0;`),
  start('february', '二月订单归档', '日期范围',
    '列出 2026 年 2 月的全部订单，状态不限。输出 id、ordered_on、status。',
    '用包含月初、不含下月月初的区间，不用计算本月天数。',
    `SELECT id, ordered_on, status FROM orders
WHERE ordered_on >= '2026-02-01' AND ordered_on < '2026-03-01';`),
  start('last-day', '月末关账日', '日期函数',
    '为每笔订单计算下单月的最后一天。输出 id、closing_day（YYYY-MM-DD）。',
    '先将日期移到当月月初，再加一个月、减一天，避免月底加月时溢出。',
    `SELECT id, date(ordered_on, 'start of month', '+1 month', '-1 day') AS closing_day
FROM orders;`),
  start('discount', '打折标价', '数值函数',
    '全部商品按现价的 88% 出售，结果换算成元并四舍五入到两位小数。输出 id、sale_yuan。',
    '先以分为单位计算折后金额，转换为元后用 ROUND 保留精度。',
    `SELECT id, ROUND(price * 0.88 / 100, 2) AS sale_yuan FROM products;`),
  start('label', '打印商品标签', '拼接文本',
    '每种商品输出一列 label，格式为“分类 / 商品名”，例如“咖啡 / 手冲壶”。斜杠两边各一个半角空格。',
    'SQLite 使用两个竖线连接文本。分隔符也要加单引号。',
    `SELECT category || ' / ' || name AS label FROM products;`),
  start('failed-cards', '失败的银行卡支付', '多条件筛选',
    '列出使用银行卡且支付失败的尝试，输出支付 id、order_id、amount。',
    "查询 payments 表，channel 的值为“银行卡”，失败状态是 failed。",
    `SELECT id, order_id, amount FROM payments
WHERE channel = '银行卡' AND status = 'failed';`),
  start('status-list', '查看订单状态分布样本', '保留重复行',
    '为每一笔既没有取消也没有退款的订单输出一行 status，重复值必须保留。',
    'status 不允许 NULL，可用 NOT IN 排除 cancelled 和 refunded。这里不需要 DISTINCT。',
    `SELECT status FROM orders WHERE status NOT IN ('cancelled', 'refunded');`),
  start('page-two', '订单列表第二页', '分页',
    '每页 4 行，按下单日降序、同日按订单号降序，返回第二页的 id、ordered_on。',
    '第二页需要跳过第一页的 4 行，同一天的订单必须有稳定次序。',
    `SELECT id, ordered_on FROM orders
ORDER BY ordered_on DESC, id DESC LIMIT 4 OFFSET 4;`, true),
  start('weekend', '周末下单', '星期',
    '查找在星期六或星期日下单的记录，状态不限，输出 id、ordered_on。',
    "strftime('%w', 日期) 返回文本，周日是 '0'，周六是 '6'。",
    `SELECT id, ordered_on FROM orders
WHERE strftime('%w', ordered_on) IN ('0', '6');`),
  start('order-code', '生成订单编号', '格式化',
    '为每笔订单生成一列 code，格式是年份、短横线和补足 5 位的订单号，例如 2026-00101。',
    'substr 截取年份。printf 的 %05d 表示整数左侧补零到五位。',
    `SELECT substr(ordered_on, 1, 4) || '-' || printf('%05d', id) AS code
FROM orders;`),
  start('line-cost', '明细小计', '乘法与别名',
    '对每条购买数量大于 1 的明细，输出 order_id、product_id、明细金额 subtotal（分）。不筛选订单状态。',
    '成交单价为 unit_price，购买件数为 qty。两个字段都在 order_items 中。',
    `SELECT order_id, product_id, qty * unit_price AS subtotal
FROM order_items WHERE qty > 1;`),
  start('availability', '库存状态标签', '条件表达式',
    '给所有商品标记库存情况，0 件为“缺货”，1 至 5 件为“偏低”，其他为“充足”。输出 id、availability。',
    'CASE 依次测试条件，先处理库存为零的分支。',
    `SELECT id, CASE WHEN stock = 0 THEN '缺货'
                WHEN stock <= 5 THEN '偏低'
                ELSE '充足' END AS availability
FROM products;`),
];
