WHENEVER OSERROR EXIT FAILURE
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
SET HEADING OFF FEEDBACK OFF ECHO OFF VERIFY OFF PAGESIZE 0 LINESIZE 200 TRIMSPOOL ON
ALTER SESSION SET CONTAINER = FREEPDB1;
ALTER SESSION SET NLS_NUMERIC_CHARACTERS = '.,';
CREATE OR REPLACE DIRECTORY movie_input AS '/dataset';
-- Free Lite has no USERS tablespace in this PDB. Give VECTOR a dedicated
-- ASSM tablespace inside the disposable instance, separate from SYSTEM.
CREATE TABLESPACE movie_data
  DATAFILE '/opt/oracle/oradata/FREE/FREEPDB1/movie_data01.dbf'
  SIZE 128M AUTOEXTEND ON NEXT 32M MAXSIZE 512M
  EXTENT MANAGEMENT LOCAL SEGMENT SPACE MANAGEMENT AUTO;
CREATE USER cinema NO AUTHENTICATION DEFAULT TABLESPACE movie_data QUOTA 512M ON movie_data;
ALTER SESSION SET CURRENT_SCHEMA = cinema;
CREATE TABLE movies (
  doc_id NUMBER PRIMARY KEY, film NUMBER NOT NULL, released NUMBER NOT NULL,
  embedding VECTOR(2048, FLOAT32) NOT NULL
) TABLESPACE movie_data;

-- One complete line fits in a PL/SQL VARCHAR2. Do not truncate the vector
-- to a SQL VARCHAR2(4000) literal or relax the dimension constraint.
DECLARE
  input_file UTL_FILE.FILE_TYPE := UTL_FILE.FOPEN('MOVIE_INPUT', 'movies.psv', 'r', 32767);
  line VARCHAR2(32767);
  first_bar PLS_INTEGER;
  second_bar PLS_INTEGER;
  third_bar PLS_INTEGER;
  coords VECTOR(2048, FLOAT32);
BEGIN
  LOOP
    BEGIN
      UTL_FILE.GET_LINE(input_file, line);
    EXCEPTION WHEN NO_DATA_FOUND THEN EXIT;
    END;
    first_bar := INSTR(line, '|');
    second_bar := INSTR(line, '|', first_bar + 1);
    third_bar := INSTR(line, '|', second_bar + 1);
    coords := TO_VECTOR(SUBSTR(line, third_bar + 1), 2048, FLOAT32);
    INSERT INTO movies VALUES (
      TO_NUMBER(SUBSTR(line, 1, first_bar - 1)),
      TO_NUMBER(SUBSTR(line, first_bar + 1, second_bar - first_bar - 1)),
      TO_NUMBER(SUBSTR(line, second_bar + 1, third_bar - second_bar - 1)), coords
    );
  END LOOP;
  UTL_FILE.FCLOSE(input_file);
  COMMIT;
END;
/
SELECT COUNT(*) || '|' || COUNT(DISTINCT film) FROM movies;

WITH scores AS (
  SELECT q.doc_id AS seed, m.film, m.released, MAX(1 - VECTOR_DISTANCE(m.embedding, q.embedding, COSINE) / 2) AS score
  FROM movies q CROSS JOIN movies m
  WHERE q.doc_id IN (0, 1, 2190, 2711) AND m.film <> q.film
  GROUP BY q.doc_id, m.film, m.released
),
scopes AS (SELECT 0 AS since_year FROM dual UNION ALL SELECT 2000 FROM dual),
ranked AS (
  SELECT seed, since_year, film, score,
         ROW_NUMBER() OVER (PARTITION BY seed, since_year ORDER BY score DESC, film) AS pos
  FROM scores CROSS JOIN scopes
  WHERE released >= since_year
)
SELECT seed || '|' || since_year || '|' || film || '|' || TO_CHAR(score, 'TM9')
FROM ranked WHERE pos <= 5
ORDER BY seed, since_year, pos;
EXIT
