CREATE TABLE movies (
  doc_id UInt32, film UInt32, released UInt16, embedding Array(Float32),
  CONSTRAINT dimensions CHECK length(embedding) = 2048
) ENGINE = MergeTree ORDER BY (released, doc_id);
INSERT INTO movies FROM INFILE '/dataset/movies.psv' FORMAT CSV;

SELECT COUNT(*), COUNT(DISTINCT film) FROM movies;

WITH scores AS (
  SELECT q.doc_id AS seed, m.film AS film, m.released AS released, MAX(1 - cosineDistance(m.embedding, q.embedding) / 2) AS score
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
