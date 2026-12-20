-- SQL Server 2022. Ordinary SQL over all 2,048 coordinates.
SET NOCOUNT ON;
SET XACT_ABORT ON;
CREATE TABLE movies (
  doc_id int PRIMARY KEY, film int NOT NULL, released int NOT NULL,
  embedding varchar(max) NOT NULL
);
BULK INSERT movies FROM '/dataset/movies.psv'
WITH (FIELDTERMINATOR = '|', ROWTERMINATOR = '0x0a', MAXERRORS = 0);

-- OPENJSON uses zero-based keys. Pivot only the four query documents.
CREATE TABLE #axes (
  axis int PRIMARY KEY, q0 float NOT NULL, q1 float NOT NULL,
  q2 float NOT NULL, q3 float NOT NULL
);
INSERT INTO #axes
SELECT CONVERT(int, j.[key]),
       SUM(CASE WHEN m.doc_id = 0 THEN CONVERT(float, j.value) ELSE 0 END),
       SUM(CASE WHEN m.doc_id = 1 THEN CONVERT(float, j.value) ELSE 0 END),
       SUM(CASE WHEN m.doc_id = 2190 THEN CONVERT(float, j.value) ELSE 0 END),
       SUM(CASE WHEN m.doc_id = 2711 THEN CONVERT(float, j.value) ELSE 0 END)
FROM movies AS m CROSS APPLY OPENJSON(m.embedding) AS j
WHERE m.doc_id IN (0, 1, 2190, 2711) GROUP BY CONVERT(int, j.[key]);

CREATE TABLE #dots (
  doc_id int PRIMARY KEY, film int NOT NULL, released int NOT NULL,
  dimensions int NOT NULL CHECK (dimensions = 2048),
  norm2 float NOT NULL CHECK (norm2 > 0),
  d0 float NOT NULL, d1 float NOT NULL, d2 float NOT NULL, d3 float NOT NULL
);
INSERT INTO #dots
SELECT m.doc_id, m.film, m.released, COUNT(v.x), SUM(v.x * v.x),
       SUM(v.x * a.q0), SUM(v.x * a.q1), SUM(v.x * a.q2), SUM(v.x * a.q3)
FROM movies AS m
CROSS APPLY OPENJSON(m.embedding) AS j
CROSS APPLY (VALUES (CONVERT(float, j.value))) AS v(x)
JOIN #axes AS a ON a.axis = CONVERT(int, j.[key])
GROUP BY m.doc_id, m.film, m.released;

SELECT COUNT(*), COUNT(DISTINCT film) FROM #dots;

WITH pairs AS (
  SELECT 0 AS seed, d.film, d.released, d.d0 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM #dots d JOIN #dots q ON q.doc_id = 0 WHERE d.film <> q.film
  UNION ALL
  SELECT 1 AS seed, d.film, d.released, d.d1 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM #dots d JOIN #dots q ON q.doc_id = 1 WHERE d.film <> q.film
  UNION ALL
  SELECT 2190 AS seed, d.film, d.released, d.d2 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM #dots d JOIN #dots q ON q.doc_id = 2190 WHERE d.film <> q.film
  UNION ALL
  SELECT 2711 AS seed, d.film, d.released, d.d3 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM #dots d JOIN #dots q ON q.doc_id = 2711 WHERE d.film <> q.film
),
scores AS (
  SELECT seed, film, released, MAX((1 + cosine) / 2) AS score
  FROM pairs GROUP BY seed, film, released
),
scopes AS (SELECT 0 AS since_year UNION ALL SELECT 2000),
ranked AS (
  SELECT seed, since_year, film, score,
         ROW_NUMBER() OVER (PARTITION BY seed, since_year ORDER BY score DESC, film) AS pos
  FROM scores CROSS JOIN scopes
  WHERE released >= since_year
)
SELECT seed, since_year, film, CONVERT(varchar(32), score, 3)
FROM ranked WHERE pos <= 5
ORDER BY seed, since_year, pos;
