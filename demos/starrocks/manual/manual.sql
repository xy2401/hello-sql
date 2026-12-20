CREATE DATABASE course;
USE course;
CREATE TABLE lesson_stock (
  warehouse_id INT NOT NULL,
  product_id BIGINT NOT NULL,
  on_hand INT NOT NULL,
  snapshot_at DATETIME NOT NULL
)
ENGINE=OLAP
PRIMARY KEY (warehouse_id, product_id)
DISTRIBUTED BY HASH(warehouse_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO lesson_stock VALUES
  (1, 101, 9, '2026-03-01 09:00:00'),
  (1, 102, 6, '2026-03-01 09:00:00'),
  (2, 101, 8, '2026-03-01 09:00:00');

INSERT INTO lesson_stock VALUES
  (1, 101, 5, '2026-03-01 11:00:00');

SELECT warehouse_id, product_id, on_hand
FROM lesson_stock
WHERE product_id = 101
ORDER BY warehouse_id;

SELECT warehouse_id, COUNT(*) AS products, SUM(on_hand) AS units
FROM lesson_stock
GROUP BY warehouse_id
ORDER BY warehouse_id;
