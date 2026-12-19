import { recordedDatabases } from './databaseNavigation';

const snapshots = import.meta.glob<string>('../../../../demos/*/docker/*.out.txt', {
  query: '?raw', import: 'default', eager: true,
});

export function dockerEvidence(product: string, kind: 'inventory' | 'session' | 'assert') {
  const db = recordedDatabases.find(item => item.id === product);
  if (!db) return '';
  const directory = 'evidenceId' in db ? db.evidenceId : db.id;
  return snapshots[`../../../../demos/${directory}/docker/${kind}.out.txt`] ?? '';
}
