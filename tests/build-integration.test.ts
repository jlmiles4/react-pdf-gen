import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createProjectFixture, runTsx } from './helpers/project-fixture';

const outputPath = 'output/react-pdf-ai-builders-guide.pdf';
const priorPdf = Buffer.from('previous validated deliverable');

function withFixture(run: (root: string) => void): void {
  const root = createProjectFixture();
  try {
    fs.writeFileSync(path.join(root, outputPath), priorPdf);
    run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function replacePage(root: string, relPath: string, page: string): void {
  fs.writeFileSync(path.join(root, 'src/pages', relPath), `
import React from 'react';
import { Page, Text } from '@react-pdf/renderer';
export default function FixturePage() { return ${page}; }
`);
}

test('missing chapter marker rejects build without changing the prior PDF or TOC map', () => {
  withFixture((root) => {
    const positions = path.join(root, 'output/toc-positions.json');
    fs.writeFileSync(positions, 'previous positions\n');
    replacePage(root, '03-introduction/00-title.tsx', '<Page size="LETTER"><Text>No chapter marker</Text></Page>');

    const result = runTsx(root, 'src/build.tsx');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /chapter\(s\) had no detected page.*01/);
    assert.deepEqual(fs.readFileSync(path.join(root, outputPath)), priorPdf);
    assert.equal(fs.readFileSync(positions, 'utf8'), 'previous positions\n');
    assert.equal(fs.existsSync(path.join(root, 'output/.build.tmp.pdf')), false);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false);
  });
});

test('repeated chapter marker rejects build before promotion', () => {
  withFixture((root) => {
    replacePage(root, '03-introduction/01-introduction.tsx', '<Page size="LETTER"><Text>CHAPTER 01</Text></Page>');

    const result = runTsx(root, 'src/build.tsx');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /ambiguous chapter marker\(s\).*01/);
    assert.deepEqual(fs.readFileSync(path.join(root, outputPath)), priorPdf);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.tmp.pdf')), false);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false);
  });
});

test('a non-LETTER page rejects the second pass without replacing the prior PDF', () => {
  withFixture((root) => {
    replacePage(root, '03-introduction/01-introduction.tsx', '<Page size="A4"><Text>Wrong paper size</Text></Page>');

    const result = runTsx(root, 'src/build.tsx');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /not uniform LETTER size.*page 4/);
    assert.deepEqual(fs.readFileSync(path.join(root, outputPath)), priorPdf);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.tmp.pdf')), false);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false);
  });
});
