import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import React from 'react';
import { Document, Page, Text, renderToFile } from '@react-pdf/renderer';

import { createProjectFixture } from './helpers/project-fixture';

function runExport(root: string) {
  return spawnSync('bash', [path.join(root, 'scripts/export-pages.sh'), '10'], {
    cwd: os.tmpdir(), encoding: 'utf8', timeout: 60_000,
  });
}

async function makePdf(file: string, count: number): Promise<void> {
  const pages = Array.from({ length: count }, (_, index) => React.createElement(Page, {
    key: index,
    size: 'LETTER',
    children: React.createElement(Text, { children: `Page ${index + 1}` }),
  }));
  await renderToFile(React.createElement(Document, { children: pages }), file);
}

test('real export replaces stale page images when a PDF shrinks', async () => {
  const root = createProjectFixture();
  try {
    const pdf = path.join(root, 'output/react-pdf-ai-builders-guide.pdf');
    const dir = path.join(root, 'output/pages');
    await makePdf(pdf, 2);
    const first = runExport(root);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /Exported 2 pages/);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['page-1.png', 'page-2.png']);
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'keep');

    await makePdf(pdf, 1);
    const second = runExport(root);
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /Exported 1 pages/);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['keep.txt', 'page-1.png']);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'page-1.png')).subarray(0, 8),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('missing or unreadable PDFs fail before deleting existing exports', () => {
  const root = createProjectFixture();
  try {
    const dir = path.join(root, 'output/pages');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'page-1.png'), 'previous export');
    const missing = runExport(root);
    assert.equal(missing.status, 1);
    assert.match(missing.stdout, /not found/);
    fs.writeFileSync(path.join(root, 'output/react-pdf-ai-builders-guide.pdf'), 'not a PDF');
    const invalid = runExport(root);
    assert.notEqual(invalid.status, 0);
    assert.equal(fs.readFileSync(path.join(dir, 'page-1.png'), 'utf8'), 'previous export');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
