export type MovieHit = [number, number];
export type MovieRanking = { row: number; top: MovieHit[] };
export type MovieReport = {
  mode: string;
  minYear: number;
  exact: boolean;
  queries: (MovieRanking & { recall: number })[];
  count: number;
  recall: number;
  p50: number;
  p95: number;
};
export interface VectorResult {
  id: string;
  version: string;
  sourceFile: string;
  runtime: string;
  execution: 'local-wsl' | 'github-actions';
  engine: { name: 'podman' | 'docker'; version: string; rootless: boolean };
  sourceSha: string;
  toolSha: string;
  imageRef: string;
  capturedAt: string;
  imageId: string;
  method?: 'ordinary-sql';
  reports?: MovieReport[];
  ranking?: (MovieRanking & { minYear: number })[];
  details?: { indexed?: number };
}

export const engines: Record<string, { modes?: Record<string, boolean> }>;
export function vectorTask(root: string, id: string): {
  sourceFile: string;
  parse(output: string): Pick<VectorResult, 'reports' | 'ranking' | 'method'>;
  assertOutput(stdout: string, stderr: string): void;
  assertVersion(value: string): void;
};
export function vectorResult(root: string, id: string): VectorResult | null;
