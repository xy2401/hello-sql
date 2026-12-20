import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { manualResult, manuals } from '../../scripts/manual-evidence.mjs';
import { manualList } from '../../docs/.vitepress/theme/data/additions';

describe('手册实测', () => {
  it('目录、输入、断言、不可变镜像和页面入口相互对应', () => {
    const ids = manualList.map(item => item.profile.id).sort();
    expect(Object.keys(manuals).sort()).toEqual(ids);
    for (const id of ids) {
      const result = manualResult(process.cwd(), id);
      expect(result?.exitCode, id).toBe(0);
      expect(result?.inputSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(result?.output.trim().length).toBeGreaterThan(0);
      for (const ref of Object.values(result!.images)) expect(ref).toMatch(/@sha256:[a-f0-9]{64}$/);
      const page = fs.readFileSync('docs/products/' + id + '/index.md', 'utf8');
      expect(page).toContain('{#capture}');
      expect(page).toContain('<ManualEvidence id="' + id + '" />');
    }
  });

  it('缺失记录时不授予实测状态，输入、镜像或输出变化时拒绝旧记录', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sql-manual-'));
    const dir = path.join(root, 'demos/h2/manual');
    try {
      fs.mkdirSync(dir, { recursive: true });
      for (const file of ['instance.json', 'manual.sql']) fs.copyFileSync('demos/h2/manual/' + file, path.join(dir, file));
      expect(manualResult(root, 'h2')).toBeNull();
      const file = path.join(dir, 'manual.sql.example.json');
      const original = fs.readFileSync('demos/h2/manual/manual.sql.example.json', 'utf8');
      const changed = JSON.parse(original);
      changed.programResult.stdout = 'OK';
      fs.writeFileSync(file, JSON.stringify(changed));
      expect(() => manualResult(root, 'h2')).toThrow(/Corrupt example record/);
      fs.writeFileSync(file, original);
      expect(manualResult(root, 'h2')?.output).toContain('3800');
      for (const name of ['manual.sql', 'instance.json']) {
        const input = path.join(dir, name);
        const data = fs.readFileSync(input, 'utf8');
        fs.writeFileSync(input, name === 'manual.sql' ? 'SELECT 1;' : data.replace(/@sha256:\w{64}/, '@sha256:' + 'f'.repeat(64)));
        expect(() => manualResult(root, 'h2')).toThrow(/Source, command or fixture changed/);
        fs.writeFileSync(input, data);
      }
    } finally {
      fs.rmSync(root, { force: true, recursive: true });
    }
  });
});
