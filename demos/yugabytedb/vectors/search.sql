CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE movies (doc_id int PRIMARY KEY, film int, released int, embedding vector(2048));
\copy movies FROM '/dataset/movies.psv' WITH (FORMAT text, DELIMITER '|')

-- <=> gives cosine distance. Convert it to a [0,1] score before grouping.
SELECT COUNT(*), COUNT(DISTINCT film) FROM movies;

WITH scores AS (
  SELECT q.doc_id AS seed, m.film, m.released, MAX(1 - (m.embedding <=> q.embedding) / 2) AS score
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
