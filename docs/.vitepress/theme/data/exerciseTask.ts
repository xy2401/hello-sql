import type { shopTables } from './ecommerce';

export const levels = ['入门', '基础', '进阶', '高级', '实战'] as const;
export type Exercise = {
  id: string;
  title: string;
  level: typeof levels[number];
  topic: string;
  prompt: string;
  hint: string;
  sql: string;
  ordered: boolean;
  writeTable?: typeof shopTables[number]['name'];
  retry?: boolean;
};

export function task(level: Exercise['level']) {
  return (id: string, title: string, topic: string, prompt: string, hint: string, sql: string,
    ordered = false, writeTable?: Exercise['writeTable'], retry = false): Exercise =>
    ({ id, title, level, topic, prompt, hint, sql, ordered, writeTable, retry });
}
