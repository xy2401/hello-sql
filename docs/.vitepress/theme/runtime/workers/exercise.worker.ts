import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { exercises } from '../../data/exercises';
import { judge, readShop } from '../exerciseJudge';

const sqlite = sqlite3InitModule();

self.onmessage = async ({ data }: MessageEvent<{ id: string; source?: string; submit?: boolean; previewData: boolean }>) => {
  try {
    const task = exercises.find(item => item.id === data.id);
    if (!task) throw new Error('题目不存在。');
    const engine = await sqlite;
    const snapshots = data.previewData ? [readShop(engine, false), readShop(engine, true)] : undefined;
    self.postMessage({ attempt: judge(engine, task, data.source, data.submit), snapshots });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
