export const scenarios = {
  bank: `WITH accounts(id, opening) AS (
  VALUES ('A', 12000), ('B', 5000), ('C', 800)
), entries(account, delta, status) AS (
  VALUES ('A', -3000, 'posted'), ('B', 3000, 'posted'),
         ('A', -1200, 'pending'), ('B', -400, 'reversed')
)
SELECT a.id, a.opening,
       COALESCE(SUM(e.delta), 0) AS net_change,
       a.opening + COALESCE(SUM(e.delta), 0) AS closing
FROM accounts a LEFT JOIN entries e
  ON e.account = a.id AND e.status = 'posted'
GROUP BY a.id, a.opening
ORDER BY a.id;`,

  friends: `WITH connections(a, b) AS (
  VALUES (1, 3), (4, 1), (1, 5), (2, 3), (3, 2), (4, 2), (2, 6)
), friends(person, friend) AS (
  SELECT a, b FROM connections
  UNION
  SELECT b, a FROM connections
)
SELECT friend FROM friends WHERE person = 1
INTERSECT
SELECT friend FROM friends WHERE person = 2
ORDER BY friend;`,

  funnel: `WITH events(session, seq, event) AS (
  VALUES ('A',1,'view'), ('A',2,'cart'), ('A',3,'pay'), ('A',4,'pay'),
         ('B',1,'view'), ('B',2,'pay'), ('B',3,'cart'),
         ('C',1,'view'), ('D',1,'pay')
)
SELECT COUNT(DISTINCT v.session) AS views,
       COUNT(DISTINCT c.session) AS carts,
       COUNT(DISTINCT p.session) AS purchases
FROM events v
LEFT JOIN events c ON c.session = v.session
  AND c.event = 'cart' AND c.seq > v.seq
LEFT JOIN events p ON p.session = c.session
  AND p.event = 'pay' AND p.seq > c.seq
WHERE v.event = 'view';`,

  loans: `WITH snapshot(day) AS (VALUES ('2026-03-10')),
loans(book, due, returned) AS (
  VALUES ('溪流图鉴', '2026-03-05', NULL),
         ('夜航手记', '2026-03-08', '2026-03-09'),
         ('素描课',   '2026-03-10', NULL),
         ('春游地图', '2026-03-09', '2026-03-12')
)
SELECT book, CAST(julianday(day) - julianday(due) AS INTEGER) AS days_late
FROM loans CROSS JOIN snapshot
WHERE due < day AND (returned IS NULL OR returned > day)
ORDER BY days_late DESC, book;`,

  logs: `WITH requests(service, code) AS (
  VALUES ('search',200), ('search',503), ('search',404), ('search',200),
         ('orders',200), ('orders',500), ('orders',502),
         ('images',503)
)
SELECT service, COUNT(*) AS requests,
       SUM(code BETWEEN 500 AND 599) AS failures,
       ROUND(100.0 * AVG(code BETWEEN 500 AND 599), 1) AS error_pct
FROM requests
GROUP BY service
HAVING COUNT(*) >= 3 AND AVG(code BETWEEN 500 AND 599) >= 0.25
ORDER BY error_pct DESC, service;`,

  movies: `WITH ratings(movie, viewer, seq, stars) AS (
  VALUES ('海岛来信',1,1,2), ('海岛来信',1,2,5), ('海岛来信',2,3,4),
         ('昨日灯火',1,4,4), ('昨日灯火',3,5,4), ('十公里',2,6,5)
), latest AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY movie, viewer ORDER BY seq DESC
  ) AS rn FROM ratings
)
SELECT movie, COUNT(*) AS voters, ROUND(AVG(stars), 1) AS mean_stars
FROM latest WHERE rn = 1
GROUP BY movie HAVING COUNT(*) >= 2
ORDER BY mean_stars DESC, movie;`,
};
