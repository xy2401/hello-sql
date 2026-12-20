CREATE DATABASE course;
USE course;
CREATE TABLE lesson_sales (
  sale_day DATE NOT NULL,
  store_id INT NOT NULL,
  event_id BIGINT NOT NULL,
  amount_cents BIGINT NOT NULL
)
DUPLICATE KEY(sale_day, store_id)
DISTRIBUTED BY HASH(store_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO lesson_sales VALUES
  ('2026-03-01', 7, 101, 1200),
  ('2026-03-01', 7, 102,  800),
  ('2026-03-01', 8, 103, 1500),
  ('2026-03-02', 7, 104, 2400);

SELECT sale_day, COUNT(*) AS events, SUM(amount_cents) AS sales
FROM lesson_sales
WHERE sale_day >= '2026-03-01' AND sale_day < '2026-03-03'
GROUP BY sale_day
ORDER BY sale_day;

SELECT event_id, COUNT(*) AS copies
FROM lesson_sales
GROUP BY event_id
HAVING COUNT(*) > 1;
