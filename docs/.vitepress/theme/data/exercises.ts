export { levels, type Exercise } from './exerciseTask';
import { startTasks } from './exerciseStart';
import { basicTasks } from './exerciseBasic';
import { advancedTasks } from './exerciseAdvanced';
import { expertTasks } from './exerciseExpert';
import { projectTasks } from './exerciseProject';

export const exercises = [
  ...startTasks,
  ...basicTasks,
  ...advancedTasks,
  ...expertTasks,
  ...projectTasks,
];

// For topics where the same question is useful to solve in different ways.
export const alternatives: Record<string, { note: string; sql: string }> = {
  'customer-orders': {
    note: '相关子查询对每个客户单独计数，没有匹配记录时 COUNT(*) 自然返回 0。',
    sql: `SELECT c.id, c.name,
       (SELECT COUNT(*) FROM orders o
        WHERE o.customer_id = c.id AND o.status = 'paid') AS paid_count
FROM customers c;`,
  },
  'never-bought': {
    note: '从全部商品集合中减去已售出的商品。两个 SELECT 必须按相同顺序输出相同类型的列。',
    sql: `SELECT id, name FROM products
EXCEPT
SELECT p.id, p.name FROM products p
JOIN order_items i ON i.product_id = p.id
JOIN orders o ON o.id = i.order_id
WHERE o.status = 'paid';`,
  },
  channels: {
    note: '用 CASE 构造 0 和 1，再求和。这种写法也适用于不提供聚合 FILTER 语法的引擎。',
    sql: `SELECT channel,
       SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS successes,
       SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failures
FROM payments GROUP BY channel;`,
  },
  'latest-order': {
    note: '对每一单检查是否存在同一客户的更新订单，用日期、编号两个值共同决定先后。',
    sql: `SELECT o.customer_id, o.id, o.ordered_on FROM orders o
WHERE NOT EXISTS (
  SELECT 1 FROM orders n WHERE n.customer_id = o.customer_id
    AND (n.ordered_on, n.id) > (o.ordered_on, o.id)
);`,
  },
  'paid-both': {
    note: '先把下单日期限定在两个月内，再按客户数出购买月份的不同值有几个。',
    sql: `SELECT customer_id FROM orders
WHERE status = 'paid' AND ordered_on >= '2026-01-01' AND ordered_on < '2026-03-01'
GROUP BY customer_id HAVING COUNT(DISTINCT substr(ordered_on, 1, 7)) = 2;`,
  },
  cursor: {
    note: '展开复合键比较。下一页的记录要么日期更早，要么日期相同且订单号更小。',
    sql: `SELECT id, ordered_on, total FROM orders
WHERE ordered_on < '2026-03-02' OR (ordered_on = '2026-03-02' AND id < 111)
ORDER BY ordered_on DESC, id DESC LIMIT 4;`,
  },
};
