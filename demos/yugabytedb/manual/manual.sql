CREATE TABLE lesson_orders (
  customer_id BIGINT NOT NULL,
  placed_at TIMESTAMPTZ NOT NULL,
  order_id BIGINT NOT NULL,
  amount_cents BIGINT NOT NULL,
  PRIMARY KEY (customer_id HASH, placed_at DESC, order_id ASC)
);

BEGIN;
INSERT INTO lesson_orders VALUES
  (7, '2026-03-01 09:00:00+00', 101, 1000),
  (7, '2026-03-03 12:00:00+00', 102, 1500),
  (7, '2026-03-03 12:00:00+00', 103, 2000),
  (8, '2026-03-04 08:00:00+00', 104,  600);
COMMIT;

SELECT order_id, amount_cents
FROM lesson_orders
WHERE customer_id = 7
ORDER BY placed_at DESC, order_id ASC
LIMIT 2;

SELECT customer_id, SUM(amount_cents) AS cents
FROM lesson_orders
GROUP BY customer_id
ORDER BY customer_id;

EXPLAIN (ANALYZE, DIST, COSTS OFF)
SELECT order_id, amount_cents
FROM lesson_orders
WHERE customer_id = 7
ORDER BY placed_at DESC, order_id ASC
LIMIT 2;
