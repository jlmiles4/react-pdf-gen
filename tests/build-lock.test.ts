import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

import { createProjectFixture, runTsx } from './helpers/project-fixture';

function startBuild(root: string): { child: ChildProcess; result: Promise<{ code: number | null; signal: NodeJS.Signals | null; output: string }> } {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/build.tsx'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout!.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr!.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  const result = new Promise<{ code: number | null; signal: NodeJS.Signals | null; output: string }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal, output }));
  });
  return { child, result };
}

async function waitForRender(root: string, child: ChildProcess): Promise<void> {
  const temp = path.join(root, 'output/.build.tmp.pdf');
  for (let i = 0; i < 3000; i++) {
    if (fs.existsSync(temp)) return;
    assert.equal(child.exitCode, null, 'build exited before creating its temporary PDF');
    await delay(20);
  }
  throw new Error('build did not start rendering in 60 seconds');
}

test('a second build fails without disturbing the active build', async () => {
  const root = createProjectFixture();
  const running = startBuild(root);
  try {
    await waitForRender(root, running.child);
    const second = runTsx(root, 'src/build.tsx');
    assert.equal(second.status, 1, second.stderr);
    assert.match(second.stderr, /another build|build lock/i);
    const first = await running.result;
    assert.equal(first.code, 0, first.output);
    assert.equal(fs.existsSync(path.join(root, 'output/react-pdf-ai-builders-guide.pdf')), true);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false);
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.result;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('an existing lock and another build’s temporary file are never removed by a losing process', () => {
  const root = createProjectFixture();
  try {
    const lock = path.join(root, 'output/.build.lock');
    const temp = path.join(root, 'output/.build.tmp.pdf');
    fs.mkdirSync(lock);
    fs.writeFileSync(temp, 'active build data');
    const result = runTsx(root, 'src/build.tsx');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /another build|build lock/i);
    assert.equal(fs.readFileSync(temp, 'utf8'), 'active build data');
    assert.equal(fs.existsSync(lock), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('terminating a build releases its lock and preserves the previous PDF', { skip: process.platform === 'win32' }, async () => {
  const root = createProjectFixture();
  const oldPdf = path.join(root, 'output/react-pdf-ai-builders-guide.pdf');
  fs.writeFileSync(oldPdf, 'prior PDF');
  const running = startBuild(root);
  try {
    await waitForRender(root, running.child);
    running.child.kill('SIGTERM');
    const result = await running.result;
    assert.notEqual(result.code, 0);
    assert.equal(fs.readFileSync(oldPdf, 'utf8'), 'prior PDF');
    const diagnostics = JSON.stringify({ result, lockExists: fs.existsSync(path.join(root, 'output/.build.lock')) });
    assert.equal(fs.existsSync(path.join(root, 'output/.build.tmp.pdf')), false, diagnostics);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false, diagnostics);
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.result;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('SIGTERM during the second render cannot promote the temporary PDF', { skip: process.platform === 'win32' }, async () => {
  const root = createProjectFixture();
  const oldPdf = path.join(root, 'output/react-pdf-ai-builders-guide.pdf');
  const positions = path.join(root, 'output/toc-positions.json');
  fs.writeFileSync(oldPdf, 'prior PDF');
  const running = startBuild(root);
  try {
    for (let i = 0; i < 3000 && !fs.existsSync(positions); i++) {
      assert.equal(running.child.exitCode, null, 'build exited before completing the first pass');
      await delay(20);
    }
    assert.equal(fs.existsSync(positions), true, 'first-pass positions were not written');
    assert.equal(running.child.exitCode, null, 'build finished before the signal');
    running.child.kill('SIGTERM');
    const result = await running.result;
    assert.notEqual(result.code, 0, result.output);
    assert.equal(fs.readFileSync(oldPdf, 'utf8'), 'prior PDF');
    assert.equal(fs.existsSync(path.join(root, 'output/.build.tmp.pdf')), false);
    assert.equal(fs.existsSync(path.join(root, 'output/.build.lock')), false);
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.result;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('SIGTERM waits for an in-flight file open before releasing the lock', { skip: process.platform === 'win32' }, async () => {
  const root = createProjectFixture();
  const lock = path.join(root, 'output/.build.lock');
  const temp = path.join(root, 'output/.build.tmp.pdf');
  const script = path.join(root, 'pending-open.ts');
  fs.writeFileSync(script, `
import fs from 'node:fs';
import crypto from 'node:crypto';
import { withBuildLock } from './src/buildLock';
const dir = ${JSON.stringify(path.join(root, 'output'))};
const temp = ${JSON.stringify(temp)};
withBuildLock(dir, temp, async () => {
  fs.writeFileSync(temp, 'existing');
  crypto.pbkdf2('a', 'b', 5000000, 32, 'sha256', () => {});
  const opened = new Promise<void>((resolve, reject) => {
    fs.open(temp, 'w', (error, fd) => {
      if (error) return reject(error);
      fs.close(fd, (closeError) => closeError ? reject(closeError) : resolve());
    });
  });
  console.log('OPEN_QUEUED');
  await opened;
}).catch(() => { process.exitCode = 1; });
`);
  const child = spawn(process.execPath, ['--import', 'tsx', script], {
    cwd: root, env: { ...process.env, UV_THREADPOOL_SIZE: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout!.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr!.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  const done = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  try {
    for (let i = 0; i < 3000 && !output.includes('OPEN_QUEUED'); i++) {
      assert.equal(child.exitCode, null, output);
      await delay(20);
    }
    assert.match(output, /OPEN_QUEUED/);
    child.kill('SIGTERM');
    const result = await done;
    assert.notEqual(result.code, 0);
    assert.equal(fs.existsSync(temp), false, `temporary file recreated after exit: ${output}`);
    assert.equal(fs.existsSync(lock), false);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await done;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a killed build leaves a lock until its owner is confirmed dead and the lock is removed', { skip: process.platform === 'win32' }, async () => {
  const root = createProjectFixture();
  const oldPdf = path.join(root, 'output/react-pdf-ai-builders-guide.pdf');
  const lock = path.join(root, 'output/.build.lock');
  fs.writeFileSync(oldPdf, 'prior PDF');
  const running = startBuild(root);
  try {
    await waitForRender(root, running.child);
    running.child.kill('SIGKILL');
    const killed = await running.result;
    assert.equal(killed.signal, 'SIGKILL');
    assert.equal(fs.existsSync(lock), true);
    const owner = JSON.parse(fs.readFileSync(path.join(lock, 'owner.json'), 'utf8')) as { pid: number; host: string; startedAt: string };
    assert.equal(owner.pid, running.child.pid);
    assert.ok(owner.host);
    assert.ok(!Number.isNaN(Date.parse(owner.startedAt)));
    const retryWhileLocked = runTsx(root, 'src/build.tsx');
    assert.equal(retryWhileLocked.status, 1);
    assert.match(retryWhileLocked.stderr, /build lock/i);
    assert.equal(fs.readFileSync(oldPdf, 'utf8'), 'prior PDF');

    // The child has exited, so manual recovery is safe in this isolated fixture.
    fs.rmSync(lock, { recursive: true });
    const recovered = runTsx(root, 'src/build.tsx');
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.equal(fs.existsSync(lock), false);
    assert.equal(fs.readFileSync(oldPdf).subarray(0, 5).toString(), '%PDF-');
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.result;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
