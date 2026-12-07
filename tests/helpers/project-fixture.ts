import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const sourceRoot = path.resolve(__dirname, '../..');

/** Isolate real scripts and their inputs so failure tests cannot alter the book. */
export function createProjectFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'react-pdf-gen-test-'));
  for (const name of ['src', 'scripts', 'fonts', 'content']) {
    fs.cpSync(path.join(sourceRoot, name), path.join(root, name), { recursive: true });
  }
  fs.symlinkSync(path.join(sourceRoot, 'node_modules'), path.join(root, 'node_modules'), 'dir');
  fs.mkdirSync(path.join(root, 'output'));
  return root;
}

export function runTsx(root: string, script: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', script], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
  });
}
