import { dirname, resolve } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

// Relative to the SQL project, shared by the loader and the dev server.
const inputs = [
  'demos/vectors/*', 'demos/milvus/manual/embedEtcd.yaml', 'scripts/vector-evidence.mjs',
  'scripts/shared-capture/vectors/*', 'scripts/shared-capture/examples/record.mjs',
  'scripts/shared-capture/capture/provenance.mjs',
];
export const vectorWatch = ['demos/*/vectors/*', ...inputs];

// The data loader declares dependencies outside VitePress's docs/ root.
// Register those inputs with the dev watcher, including new capture files.
export function watchVectorEvidence(slugs: string[]): Plugin {
  return {
    name: 'hello-sql:watch-vector-evidence',
    apply: 'serve',
    configureServer(server) {
      const root = resolve(server.config.root, '..');
      const loader = normalizePath(resolve(root, 'docs/.vitepress/theme/data/vectorEvidence.data.ts'));
      const dirs = slugs.map(slug => resolve(root, 'demos', slug, 'vectors'));
      server.watcher.add([
        ...dirs,
        ...inputs.map(path => resolve(root, path.endsWith('/*') ? dirname(path) : path)),
      ]);

      // VitePress handles changes. The first publication and removal also
      // change the set of products, even if no Markdown file is edited.
      const refresh = (file: string) => {
        if (!file.endsWith('.example.json') || !dirs.includes(dirname(resolve(file)))) return;
        const mod = server.moduleGraph.getModuleById(loader);
        if (mod) void server.reloadModule(mod);
      };
      server.watcher.on('add', refresh).on('unlink', refresh);
    },
  };
}
