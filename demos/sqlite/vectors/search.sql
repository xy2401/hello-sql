.bail on
.mode list
.separator "|"
CREATE TABLE movies (doc_id INTEGER PRIMARY KEY, film INTEGER, released INTEGER, embedding TEXT);
.import /dataset/movies.psv movies
SELECT COUNT(*), COUNT(DISTINCT film) FROM movies;

-- Pivot the four query vectors once. Each document then needs only one
-- pass over json_each, without materializing a 7-million-row coordinate table.
CREATE TEMP TABLE queries (axis INTEGER PRIMARY KEY, q0 REAL, q1 REAL, q2 REAL, q3 REAL);
INSERT INTO queries
SELECT j.key,
       MAX(CASE WHEN m.doc_id = 0 THEN j.value END),
       MAX(CASE WHEN m.doc_id = 1 THEN j.value END),
       MAX(CASE WHEN m.doc_id = 2190 THEN j.value END),
       MAX(CASE WHEN m.doc_id = 2711 THEN j.value END)
FROM movies AS m, json_each(m.embedding) AS j
WHERE m.doc_id IN (0, 1, 2190, 2711) GROUP BY j.key;

CREATE TEMP TABLE dots AS
SELECT m.doc_id, m.film, m.released, SUM(j.value * j.value) AS norm2,
       SUM(j.value * q.q0) AS d0,
       SUM(j.value * q.q1) AS d1,
       SUM(j.value * q.q2) AS d2,
       SUM(j.value * q.q3) AS d3
FROM movies m CROSS JOIN json_each(m.embedding) j CROSS JOIN queries q
WHERE q.axis = j.key GROUP BY m.doc_id;
CREATE UNIQUE INDEX docs ON dots(doc_id);

WITH pairs AS (
  SELECT 0 AS seed, d.film, d.released, d.d0 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM dots d JOIN dots q ON q.doc_id = 0 WHERE d.film <> q.film
  UNION ALL
  SELECT 1 AS seed, d.film, d.released, d.d1 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM dots d JOIN dots q ON q.doc_id = 1 WHERE d.film <> q.film
  UNION ALL
  SELECT 2190 AS seed, d.film, d.released, d.d2 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM dots d JOIN dots q ON q.doc_id = 2190 WHERE d.film <> q.film
  UNION ALL
  SELECT 2711 AS seed, d.film, d.released, d.d3 / sqrt(d.norm2 * q.norm2) AS cosine
  FROM dots d JOIN dots q ON q.doc_id = 2711 WHERE d.film <> q.film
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
SELECT seed, since_year, film, score
FROM ranked WHERE pos <= 5
ORDER BY seed, since_year, pos;
