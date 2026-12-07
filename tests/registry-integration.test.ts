import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createProjectFixture, runTsx } from './helpers/project-fixture';

function withFixture(run: (root: string) => void): void {
  const root = createProjectFixture();
  try { run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

function addPage(root: string, relPath: string): void {
  const file = path.join(root, 'src/pages', relPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'export default function Page() { return null; }\n');
}

test('sync orders chapter pages and leftovers, and does not rewrite an unchanged registry', () => {
  withFixture((root) => {
    addPage(root, '03-introduction/02-extra.tsx');
    addPage(root, '16-unlisted/01-extra.tsx');
    const first = runTsx(root, 'scripts/sync-project.ts');
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stderr, /16-unlisted\/01-extra/);
    const registry = path.join(root, 'src/registry.ts');
    const text = fs.readFileSync(registry, 'utf8');
    const ordered = [
      '03-introduction/00-title', '03-introduction/01-introduction',
      '03-introduction/02-extra', '03-introduction/03-',
      '16-unlisted/01-extra', '15-conclusion/01-conclusion',
    ];
    const offsets = ordered.map((name) => text.indexOf(`'./pages/${name}`));
    assert.ok(offsets.every((offset) => offset >= 0));
    assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b));
    const oldTime = new Date('2020-01-01T00:00:00Z');
    fs.utimesSync(registry, oldTime, oldTime);
    const second = runTsx(root, 'scripts/sync-project.ts');
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /Registry already current/);
    assert.equal(fs.statSync(registry).mtimeMs, oldTime.getTime());
  });
});

test('sync rejects duplicate page prefixes without replacing the registry', () => {
  withFixture((root) => {
    addPage(root, '03-introduction/01-duplicate.tsx');
    const registry = path.join(root, 'src/registry.ts');
    fs.writeFileSync(registry, 'previous registry\n');
    const result = runTsx(root, 'scripts/sync-project.ts');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /sharing a numeric prefix/);
    assert.equal(fs.readFileSync(registry, 'utf8'), 'previous registry\n');
  });
});

test('sync detects sanitized identifier collisions and missing chapter and chrome files', () => {
  withFixture((root) => {
    addPage(root, '16-unlisted/alpha+.tsx');
    addPage(root, '16-unlisted/alpha.tsx');
    fs.rmSync(path.join(root, 'src/pages/03-introduction/00-title.tsx'));
    fs.rmSync(path.join(root, 'src/pages/15-conclusion'), { recursive: true });
    const result = runTsx(root, 'scripts/sync-project.ts');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /generated component identifier collision/);
    assert.match(result.stderr, /manifest entryPage\(s\) without a matching file/);
    assert.match(result.stderr, /chrome folder\(s\) with no page files/);
  });
});
