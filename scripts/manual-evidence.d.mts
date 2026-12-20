export interface ManualResult {
  sourceFile: string;
  version: string;
  input: string;
  inputSha256: string;
  output: string;
  stderr: string;
  runtime: string;
  command: string;
  execution: 'local-wsl' | 'github-actions';
  engine: { name: 'podman' | 'docker'; version: string; rootless: boolean };
  capturedAt: string;
  exitCode: number;
  sourceSha: string;
  toolSha: string;
  images: Record<string, string>;
  imageId: string;
  workflowUrl: string | null;
}

export const manuals: Record<string, unknown>;
export function manualResult(root: string, id: string): ManualResult | null;
