import { lessons, type SqlLesson } from '../data/lessonExamples';
import type { EngineId } from './types';

const examples: Partial<Record<EngineId, SqlLesson[]>> = {
  sqlite: lessons,
  indexeddb: [{
    id: 'author-books', title: '按作者索引找书',
    sql: `const books = await helpers.getByIndex('by_author', 'Ada');
return books.map(({ title, rating }) => ({ title, rating }))
  .sort((a, b) => b.rating - a.rating);`,
  }],
  surrealdb: [{
    id: 'record-links', title: '从报名记录读取姓名与课程',
    sql: `SELECT student.name AS learner, course.title AS title, status
FROM enrollment
WHERE course = course:sql
ORDER BY status;`,
  }, {
    id: 'lesson-list', title: '按课程列出章节',
    sql: `SELECT position, title, score
FROM lesson
WHERE course = course:sql
ORDER BY position;`,
  }],
  duckdb: [{
    id: 'csv-analysis', title: '按日期汇总 CSV 订单',
    sql: `SELECT sale_day, COUNT(*) AS orders, SUM(amount) AS sales
FROM read_csv_auto('hello-sql-orders.csv')
GROUP BY sale_day
ORDER BY sale_day;`,
  }],
  pglite: [{
    id: 'jsonb-query', title: '从 JSONB 筛选课程',
    sql: `WITH catalog AS (
  SELECT jsonb_build_object(
    'title', title, 'category', category, 'score', score
  ) AS doc
  FROM lessons
)
SELECT doc ->> 'title' AS title, (doc ->> 'score')::numeric AS score
FROM catalog
WHERE doc @> '{"category":"SQL 基础"}'::jsonb
ORDER BY score DESC, title;`,
  }],
};

// Only local, reviewed examples can prefill the editor. Never run URL text.
export function workbenchExample(engine: EngineId, id: string | null) {
  return examples[engine]?.find(example => example.id === id);
}

export function workbenchExamples(engine: EngineId) {
  return examples[engine] ?? [];
}
