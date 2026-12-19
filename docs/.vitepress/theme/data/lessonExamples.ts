export interface SqlLesson {
  id: string;
  title: string;
  sql: string;
}

// The lesson page and the workbench both read from this list. Any DDL or
// write targets temporary objects and leaves the user's sample data intact.
export const lessons: SqlLesson[] = [
  {
    id: 'database', title: '数据库入门',
    sql: `SELECT id, title, instructor_id, published
FROM courses
ORDER BY id;`,
  },
  {
    id: 'select-basic', title: '第一条 SQL',
    sql: `SELECT title, category, score
FROM lessons
WHERE score >= 90
ORDER BY score DESC, id
LIMIT 10;`,
  },
  {
    id: 'filter', title: '条件查询',
    sql: `SELECT id, title, score
FROM lessons
WHERE category IN ('SQL 基础', '性能')
  AND (score BETWEEN 90 AND 92 OR title LIKE 'JOIN%')
ORDER BY id;`,
  },
  {
    id: 'pagination', title: '排序与分页',
    sql: `SELECT id, title, score
FROM lessons
ORDER BY score DESC, id ASC
LIMIT 3 OFFSET 3;`,
  },
  {
    id: 'null', title: 'NULL 与三值逻辑',
    sql: `WITH candidates(id) AS (VALUES (1), (2), (NULL))
SELECT id,
       id NOT IN (2, NULL) AS outside,
       id IS NULL AS missing,
       COALESCE(id, 0) AS display_id
FROM candidates
ORDER BY id IS NULL, id;`,
  },
  {
    id: 'functions', title: '常用函数',
    sql: `SELECT name,
       lower(substr(email, 1, instr(email, '@') - 1)) AS login,
       date(created_at, '+7 days') AS follow_up,
       CAST(strftime('%m', created_at) AS INTEGER) AS month
FROM users
WHERE role = 'student'
ORDER BY id;`,
  },
  {
    id: 'case', title: '条件表达式',
    sql: `SELECT title, score,
       CASE
         WHEN score >= 95 THEN '精选'
         WHEN score >= 90 THEN '推荐'
         ELSE '常规'
       END AS label
FROM lessons
WHERE id IN (1, 2, 3, 7, 9)
ORDER BY score DESC, id;`,
  },
  {
    id: 'aggregate', title: '聚合与分组',
    sql: `SELECT category,
       COUNT(*) AS chapters,
       SUM(score) AS total,
       ROUND(AVG(score), 1) AS mean,
       MAX(score) AS best
FROM lessons
WHERE score >= 89
GROUP BY category
HAVING COUNT(*) >= 2
ORDER BY mean DESC, category;`,
  },
  {
    id: 'join-left', title: '多表连接',
    sql: `SELECT c.id, c.title,
       COUNT(e.user_id) AS enrolled_students,
       COUNT(CASE WHEN e.status = 'active' THEN 1 END) AS active_students
FROM courses AS c
LEFT JOIN enrollments AS e ON e.course_id = c.id
GROUP BY c.id, c.title
ORDER BY c.id;`,
  },
  {
    id: 'subqueries', title: '子查询',
    sql: `SELECT l.id, l.title
FROM lessons AS l
WHERE NOT EXISTS (
  SELECT 1 FROM lesson_progress AS p
  WHERE p.lesson_id = l.id
)
ORDER BY l.id;`,
  },
  {
    id: 'sets', title: '集合运算',
    sql: `SELECT user_id FROM enrollments WHERE course_id = 1
EXCEPT
SELECT user_id FROM enrollments WHERE course_id = 3
ORDER BY user_id;`,
  },
  {
    id: 'cte', title: '递归与 CTE',
    sql: `WITH RECURSIVE days(day) AS (
  SELECT '2026-03-01'
  UNION ALL
  SELECT date(day, '+1 day') FROM days
  WHERE day < '2026-03-05'
)
SELECT d.day, COUNT(e.user_id) AS signups
FROM days AS d
LEFT JOIN enrollments AS e ON e.enrolled_at = d.day
GROUP BY d.day
ORDER BY d.day;`,
  },
  {
    id: 'window-rank', title: '窗口函数',
    sql: `WITH scores(id, score) AS (
  VALUES (1, 95), (2, 95), (3, 90), (4, 80)
)
SELECT id, score,
       ROW_NUMBER() OVER (ORDER BY score DESC, id) AS seq,
       RANK() OVER score_order AS place,
       DENSE_RANK() OVER score_order AS tier,
       LAG(score) OVER (ORDER BY score DESC, id) AS previous
FROM scores
WINDOW score_order AS (ORDER BY score DESC)
ORDER BY seq;`,
  },
  {
    id: 'writes', title: '数据写入',
    sql: `CREATE TEMP TABLE demo_bookmarks (
  lesson_id INTEGER PRIMARY KEY,
  note TEXT NOT NULL
);
INSERT INTO temp.demo_bookmarks VALUES (1, '复习'), (2, '已读');
INSERT INTO temp.demo_bookmarks VALUES (1, '今晚复习')
ON CONFLICT(lesson_id) DO UPDATE SET note = excluded.note;
UPDATE temp.demo_bookmarks SET note = note || '！' WHERE lesson_id = 1;
DELETE FROM temp.demo_bookmarks WHERE lesson_id = 2;
SELECT * FROM temp.demo_bookmarks ORDER BY lesson_id;
DROP TABLE temp.demo_bookmarks;`,
  },
  {
    id: 'schema', title: '表结构与约束',
    sql: `CREATE TEMP TABLE demo_learners (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE
);
CREATE TEMP TABLE demo_attempts (
  learner_id INTEGER NOT NULL REFERENCES demo_learners(id),
  lesson_id INTEGER NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  PRIMARY KEY (learner_id, lesson_id)
) STRICT;
INSERT INTO temp.demo_learners VALUES (1, 'alice@example.test');
INSERT INTO temp.demo_attempts VALUES (1, 2, 94), (1, 3, 97);
SELECT * FROM temp.demo_attempts ORDER BY learner_id, lesson_id;
DROP TABLE temp.demo_attempts;
DROP TABLE temp.demo_learners;`,
  },
  {
    id: 'views', title: '视图与临时表',
    sql: `CREATE TEMP TABLE demo_scores AS SELECT id, score FROM lessons;
CREATE TEMP VIEW demo_recommended AS
  SELECT id FROM temp.demo_scores WHERE score >= 90;
CREATE TEMP TABLE demo_snapshot AS SELECT * FROM temp.demo_recommended;
UPDATE temp.demo_scores SET score = 90 WHERE id = 1;
SELECT (SELECT COUNT(*) FROM temp.demo_recommended) AS live_count,
       (SELECT COUNT(*) FROM temp.demo_snapshot) AS snapshot_count;
DROP TABLE temp.demo_snapshot;
DROP VIEW temp.demo_recommended;
DROP TABLE temp.demo_scores;`,
  },
  {
    id: 'transaction-rollback', title: '事务与并发',
    sql: `CREATE TEMP TABLE demo_grades AS
  SELECT id, score FROM lessons WHERE category = 'SQL 基础';
BEGIN;
UPDATE temp.demo_grades SET score = score + 1;
SELECT id, score AS changed FROM temp.demo_grades ORDER BY id;
ROLLBACK;
SELECT id, score AS restored FROM temp.demo_grades ORDER BY id;
DROP TABLE temp.demo_grades;`,
  },
  {
    id: 'indexes', title: '索引与执行计划',
    sql: `CREATE TEMP TABLE demo_lessons AS SELECT * FROM lessons;
CREATE INDEX temp.demo_category ON demo_lessons(category);
EXPLAIN QUERY PLAN
SELECT title, score FROM temp.demo_lessons
WHERE category = 'SQL 基础' ORDER BY score DESC;

CREATE INDEX temp.demo_category_score ON demo_lessons(category, score DESC);
EXPLAIN QUERY PLAN
SELECT title, score FROM temp.demo_lessons
WHERE category = 'SQL 基础' ORDER BY score DESC;
DROP TABLE temp.demo_lessons;`,
  },
  {
    id: 'json', title: 'JSON 与半结构化数据',
    sql: `WITH resources(id, doc) AS (
  VALUES (1, '{"kind":"视频","tags":["SQL","索引"]}'),
         (2, '{"kind":"文章","tags":[]}'),
         (3, '{"kind":"测验"}')
)
SELECT r.id, json_extract(r.doc, '$.kind') AS kind,
       json_type(r.doc, '$.tags') AS tags_type,
       t.value AS tag
FROM resources AS r
LEFT JOIN json_each(r.doc, '$.tags') AS t ON TRUE
ORDER BY r.id, t.key;`,
  },
  {
    id: 'project', title: '综合实战',
    sql: `WITH roster AS (
  SELECT e.course_id, e.user_id, cl.lesson_id, p.completed
  FROM enrollments AS e
  JOIN course_lessons AS cl ON cl.course_id = e.course_id
  LEFT JOIN lesson_progress AS p
    ON p.user_id = e.user_id AND p.lesson_id = cl.lesson_id
)
SELECT c.id, c.title,
       COUNT(DISTINCT r.user_id) AS students,
       COUNT(r.lesson_id) AS assigned,
       COUNT(CASE WHEN r.completed = 1 THEN 1 END) AS finished,
       ROUND(100.0 * COUNT(CASE WHEN r.completed = 1 THEN 1 END)
             / NULLIF(COUNT(r.lesson_id), 0), 1) AS percent_done
FROM courses AS c
LEFT JOIN roster AS r ON r.course_id = c.id
GROUP BY c.id, c.title
ORDER BY c.id;`,
  },
];

// Keep the original six named exports for consumers of the homepage examples.
function source(id: string) {
  return lessons.find(lesson => lesson.id === id)!.sql;
}

export const queryExample = source('select-basic');
export const joinExample = source('join-left');
export const windowExample = source('window-rank');
export const schemaExample = source('schema');
export const transactionExample = source('transaction-rollback');
export const explainExample = source('indexes');
