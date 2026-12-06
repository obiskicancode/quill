import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function unusedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/** No repository .env files or credentials enter the isolated application. */
export async function startIsolatedApp(
  env: Record<string, string>,
  port: number,
) {
  const root = process.cwd();
  const dir = await mkdtemp(path.join(tmpdir(), 'quill-workflow-'));
  const ignored = new Set([
    'node_modules',
    '.git',
    '.next',
    '.tmp',
    '.uploads',
    'test-results',
    'playwright-report',
  ]);
  await cp(root, dir, {
    recursive: true,
    filter: (source) => {
      const first = path.relative(root, source).split(path.sep)[0];
      return !ignored.has(first) && !path.basename(source).startsWith('.env');
    },
  });
  await symlink(
    path.join(root, 'node_modules'),
    path.join(dir, 'node_modules'),
    'dir',
  );
  const output = createWriteStream(path.join(dir, 'server.log'));
  const child = spawn(
    process.execPath,
    [
      path.join(root, 'node_modules/next/dist/bin/next'),
      'dev',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        ...env,
        NODE_ENV: 'development',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const parentExit = () => {
    child.kill('SIGTERM');
  };
  process.once('exit', parentExit);
  child.stdout.pipe(output);
  child.stderr.pipe(output);
  const stop = async () => {
    process.off('exit', parentExit);
    if (child.exitCode === null) {
      const exited = new Promise<void>((resolve) =>
        child.once('exit', () => resolve()),
      );
      child.kill('SIGTERM');
      const kill = setTimeout(() => child.kill('SIGKILL'), 10_000);
      await exited;
      clearTimeout(kill);
    }
    output.end();
    await rm(dir, { recursive: true, force: true });
  };
  try {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null)
        throw new Error(`Isolated app exited; see ${dir}/server.log`);
      if (
        await fetch(`http://127.0.0.1:${port}/api/health`, {
          signal: AbortSignal.timeout(5000),
        }).then(
          (r) => r.ok,
          () => false,
        )
      )
        return { stop, dir };
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`Isolated app failed readiness; see ${dir}/server.log`);
  } catch (error) {
    await stop();
    throw error;
  }
}
