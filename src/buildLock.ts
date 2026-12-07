import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Serialize writers of the shared PDF, temporary file, and TOC positions. */
export async function withBuildLock<T>(
  outputDir: string,
  tempFile: string,
  build: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const lockDir = path.join(outputDir, '.build.lock');
  try {
    fs.mkdirSync(lockDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(
        `Another build may be running: build lock exists at ${lockDir}. ` +
        'If no build is active, remove this directory and retry.',
      );
    }
    throw error;
  }

  try {
    fs.writeFileSync(path.join(lockDir, 'owner.json'), JSON.stringify({
      pid: process.pid,
      host: os.hostname(),
      startedAt: new Date().toISOString(),
    }) + '\n');
  } catch (error) {
    fs.rmSync(lockDir, { recursive: true, force: true });
    throw error;
  }

  let active = true;
  const cleanup = () => {
    if (!active) return;
    active = false;
    fs.rmSync(tempFile, { force: true });
    fs.rmSync(lockDir, { recursive: true, force: true });
  };
  const onExit = () => {
    try { cleanup(); } catch { /* Leave the lock in place if cleanup fails. */ }
  };
  // Let in-flight asynchronous file operations settle before cleanup. Calling
  // process.exit() here can race a queued open that recreates the temp file.
  const controller = new AbortController();
  const onInterrupt = () => controller.abort(new Error('Build interrupted by SIGINT'));
  const onTerminate = () => controller.abort(new Error('Build interrupted by SIGTERM'));
  process.on('exit', onExit);
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);
  try {
    const result = await build(controller.signal);
    controller.signal.throwIfAborted();
    return result;
  } finally {
    process.off('exit', onExit);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    cleanup();
  }
}
