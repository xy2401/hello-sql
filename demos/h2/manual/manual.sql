CREATE TABLE receipt (
  receipt_id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0)
);
INSERT INTO receipt VALUES
  (101, 1, 1200), (102, 1, 2400), (103, 2, 800);
MERGE INTO receipt (receipt_id, shop_id, amount_cents)
KEY (receipt_id) VALUES (102, 1, 2600);
MERGE INTO receipt (receipt_id, shop_id, amount_cents)
KEY (receipt_id) VALUES (102, 1, 2600);
SELECT receipt_id, amount_cents
FROM receipt WHERE shop_id = 1
ORDER BY amount_cents DESC, receipt_id;

SELECT shop_id, COUNT(*) AS receipts,
       SUM(amount_cents) AS total_cents
FROM receipt
GROUP BY shop_id
ORDER BY shop_id;

CREATE INDEX receipt_by_shop ON receipt(shop_id, amount_cents DESC, receipt_id);
EXPLAIN ANALYZE
SELECT receipt_id, amount_cents
FROM receipt
WHERE shop_id = 1
ORDER BY amount_cents DESC, receipt_id;
