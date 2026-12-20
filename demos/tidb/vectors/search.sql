CREATE DATABASE cinema;
USE cinema;
CREATE TABLE movies (
  doc_id INT PRIMARY KEY, film INT NOT NULL, released INT NOT NULL,
  embedding VECTOR(2048) NOT NULL
);
LOAD DATA LOCAL INFILE '/dataset/movies.psv' INTO TABLE movies FIELDS TERMINATED BY '|';

-- Exact computation on a single TiDB server. No TiFlash index is assumed.
SELECT COUNT(*), COUNT(DISTINCT film) FROM movies;

WITH scores AS (
  SELECT q.doc_id AS seed, m.film, m.released, MAX(1 - VEC_COSINE_DISTANCE(m.embedding, q.embedding) / 2) AS score
  FROM movies q CROSS JOIN movies m
  WHERE q.doc_id IN (0, 1, 2190, 2711) AND m.film <> q.film
  GROUP BY q.doc_id, m.film, m.released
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
