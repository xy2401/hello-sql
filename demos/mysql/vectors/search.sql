-- MySQL 8.4 Community. Ordinary SQL only, without VECTOR or DISTANCE().
CREATE DATABASE cinema;
USE cinema;
CREATE TABLE movies (
  doc_id INT PRIMARY KEY, film INT NOT NULL, released INT NOT NULL,
  embedding JSON NOT NULL, CHECK (JSON_LENGTH(embedding) = 2048)
);
LOAD DATA LOCAL INFILE '/dataset/movies.psv' INTO TABLE movies FIELDS TERMINATED BY '|';

-- Keep one row per axis, not one row per (movie, query, axis).
CREATE TEMPORARY TABLE axes (
  axis INT PRIMARY KEY, q0 DOUBLE NOT NULL, q1 DOUBLE NOT NULL,
  q2 DOUBLE NOT NULL, q3 DOUBLE NOT NULL
);
INSERT INTO axes
SELECT j.axis,
       MAX(CASE WHEN m.doc_id = 0 THEN j.x END),
       MAX(CASE WHEN m.doc_id = 1 THEN j.x END),
       MAX(CASE WHEN m.doc_id = 2190 THEN j.x END),
       MAX(CASE WHEN m.doc_id = 2711 THEN j.x END)
FROM movies AS m
CROSS JOIN JSON_TABLE(m.embedding, '$[*]' COLUMNS (
  axis FOR ORDINALITY, x DOUBLE PATH '$' ERROR ON ERROR
)) AS j
WHERE m.doc_id IN (0, 1, 2190, 2711) GROUP BY j.axis;

CREATE TABLE dots (
  doc_id INT PRIMARY KEY, film INT NOT NULL, released INT NOT NULL,
  dimensions INT NOT NULL CHECK (dimensions = 2048),
  norm2 DOUBLE NOT NULL CHECK (norm2 > 0),
  d0 DOUBLE NOT NULL, d1 DOUBLE NOT NULL, d2 DOUBLE NOT NULL, d3 DOUBLE NOT NULL
);
INSERT INTO dots
SELECT m.doc_id, m.film, m.released, COUNT(j.x), SUM(j.x * j.x),
       SUM(j.x * a.q0), SUM(j.x * a.q1), SUM(j.x * a.q2), SUM(j.x * a.q3)
FROM movies AS m
CROSS JOIN JSON_TABLE(m.embedding, '$[*]' COLUMNS (
  axis FOR ORDINALITY, x DOUBLE PATH '$' ERROR ON ERROR
)) AS j
JOIN axes AS a ON a.axis = j.axis
GROUP BY m.doc_id, m.film, m.released;

SELECT COUNT(*), COUNT(DISTINCT film) FROM dots;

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
