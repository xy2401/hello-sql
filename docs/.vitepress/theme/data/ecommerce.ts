// Prices are integer cents. A sale is recognized on the date of a paid order.
export const shopTables = [
  { name: 'customers', label: '客户', fields: 'id, name, city, joined_on' },
  { name: 'products', label: '商品', fields: 'id, name, category, price, stock' },
  { name: 'orders', label: '订单', fields: 'id, customer_id, ordered_on, status, total' },
  { name: 'order_items', label: '订单明细', fields: 'order_id, product_id, qty, unit_price' },
  { name: 'payments', label: '支付尝试', fields: 'id, order_id, channel, status, amount' },
] as const;

export const ecommerceSql = `PRAGMA foreign_keys = ON;
CREATE TABLE customers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL,
  city TEXT, joined_on TEXT NOT NULL
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price >= 0), stock INTEGER NOT NULL CHECK(stock >= 0)
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
  ordered_on TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('paid','pending','cancelled','refunded')),
  total INTEGER NOT NULL CHECK(total >= 0)
);
CREATE TABLE order_items (
  order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES products(id),
  qty INTEGER NOT NULL CHECK(qty > 0), unit_price INTEGER NOT NULL CHECK(unit_price >= 0),
  PRIMARY KEY (order_id, product_id)
) WITHOUT ROWID;
CREATE TABLE payments (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
  channel TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('success','failed')),
  amount INTEGER NOT NULL CHECK(amount > 0)
);
INSERT INTO customers VALUES
  (1,'林晓','杭州','2025-12-15'), (2,'周宁','上海','2026-01-02'),
  (3,'苏禾','杭州','2026-01-06'), (4,'秦川',NULL,'2026-01-09'),
  (5,'孟雪','成都','2026-02-01'), (6,'赵舟','成都','2026-03-11');
INSERT INTO products VALUES
  (1,'手冲壶','咖啡',15900,8), (2,'咖啡豆','咖啡',6800,15),
  (3,'笔记本','文具',2500,0), (4,'签字笔','文具',600,40),
  (5,'保温杯','日用',9900,3), (6,'滤纸','咖啡',2500,5),
  (7,'帆布袋','日用',3900,12);
INSERT INTO orders VALUES
  (101,1,'2026-01-03','paid',18400), (102,2,'2026-01-04','paid',13600),
  (103,1,'2026-01-08','cancelled',9900), (104,3,'2026-01-11','paid',3700),
  (105,4,'2026-01-31','refunded',9900), (106,2,'2026-02-01','paid',7500),
  (107,3,'2026-02-12','paid',16700), (108,5,'2026-02-28','pending',6800),
  (109,1,'2026-03-01','paid',9901), (110,4,'2026-03-02','paid',3099),
  (111,2,'2026-03-02','paid',9900), (112,3,'2026-03-06','pending',1200);
INSERT INTO order_items VALUES
  (101,1,1,15900), (101,6,1,2500), (102,2,2,6800), (103,5,1,9900),
  (104,3,1,2500), (104,4,2,600), (105,5,1,9900), (106,3,3,2500),
  (107,2,1,6800), (107,5,1,9900), (108,2,1,6800), (109,5,1,9901),
  (110,3,1,2500), (110,4,1,599), (111,2,1,6800), (111,6,1,2500),
  (112,4,2,600);
INSERT INTO payments VALUES
  (1,101,'钱包','success',18400), (2,102,'银行卡','failed',13600),
  (3,102,'钱包','success',13600), (4,104,'银行卡','success',3700),
  (5,105,'钱包','success',9900), (6,106,'钱包','success',7500),
  (7,107,'银行卡','success',10000), (8,107,'钱包','success',6700),
  (9,108,'银行卡','failed',6800), (10,109,'钱包','success',9901),
  (11,110,'银行卡','success',3099), (12,111,'钱包','success',9900);`;

// A second independent run adds ties, a second unsold item and non-consecutive keys.
export const shopVariation = `
INSERT INTO customers VALUES
  (9,'徐星',NULL,'2026-02-23'), (12,'刘夏','北京','2025-12-31'), (16,'赵舟','杭州','2026-03-21');
INSERT INTO products VALUES (15,'旧款圆珠笔','文具',600,10), (22,'挂耳咖啡','咖啡',17801,6);
INSERT INTO orders VALUES
  (96,12,'2026-01-01','paid',1200), (114,9,'2026-03-02','paid',13600),
  (115,1,'2026-02-10','paid',18400), (116,3,'2026-03-01','paid',20400),
  (119,2,'2026-03-02','paid',13600), (120,3,'2026-03-07','cancelled',2500),
  (121,9,'2026-05-02','refunded',9900), (125,9,'2026-02-25','pending',9900),
  (150,9,'2026-05-01','paid',13600);
INSERT INTO order_items VALUES
  (96,4,2,600), (114,22,2,6800), (115,1,1,15900), (115,6,1,2500),
  (116,2,3,6800), (119,2,2,6800), (120,3,1,2500), (121,5,1,9900),
  (125,5,1,9900), (150,2,2,6800);
INSERT INTO payments VALUES
  (13,96,'钱包','success',1200), (14,114,'银行卡','success',13600),
  (15,119,'钱包','success',13600), (16,150,'银行卡','success',5000),
  (17,150,'钱包','success',8600), (18,119,'银行卡','failed',13600),
  (19,115,'钱包','success',18400), (20,116,'银行卡','success',20400),
  (21,121,'钱包','success',9900);
UPDATE products SET stock = 1 WHERE id = 7;
UPDATE orders SET total = 9400 WHERE id = 111;
UPDATE orders SET status = 'paid' WHERE id = 108;`;
