import doris from './doris';
import starrocks from './starrocks';
import oceanbase from './oceanbase';
import yugabytedb from './yugabytedb';
import h2 from './h2';
import hsqldb from './hsqldb';
import firebird from './firebird';
import milvus from './milvus';
import qdrant from './qdrant';
import iotdb from './iotdb';
import hbase from './hbase';
import rocksdb from './rocksdb';
import leveldb from './leveldb';
import surrealdb from './surrealdb';
import type { ProductAddition } from './types';

export const manuals = {
  doris, starrocks, oceanbase, yugabytedb, h2, hsqldb, firebird,
  milvus, qdrant, iotdb, hbase, rocksdb, leveldb, surrealdb,
} satisfies Record<string, ProductAddition>;

export const manualList: ProductAddition[] = Object.values(manuals);
export function findManual(id: string): ProductAddition | undefined {
  return Object.hasOwn(manuals, id) ? manuals[id as keyof typeof manuals] : undefined;
}
