CREATE DATABASE lesson;
USE lesson;
CREATE TABLE lesson_inventory (
  warehouse_id INT NOT NULL,
  product_id BIGINT NOT NULL,
  stock INT NOT NULL,
  PRIMARY KEY (warehouse_id, product_id)
);

START TRANSACTION;
INSERT INTO lesson_inventory VALUES
  (1, 101, 8), (1, 102, 2), (2, 101, 12);
COMMIT;

START TRANSACTION;
UPDATE lesson_inventory
SET stock = stock - 6
WHERE warehouse_id = 1 AND product_id = 101
  AND stock >= 6;

SELECT warehouse_id, product_id, stock
FROM lesson_inventory
WHERE warehouse_id = 1 AND product_id = 101;
ROLLBACK;

SELECT product_id, SUM(stock) AS total_stock
FROM lesson_inventory
GROUP BY product_id
ORDER BY product_id;
