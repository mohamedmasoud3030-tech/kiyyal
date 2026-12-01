/**
 * Shared real-server harness for the browser journeys: one free port, one
 * production `next build`, one `next start` against the spec's disposable
 * PostgreSQL, and a clean shutdown. Extracted from operator-journey,
 * offline-journey and mobile-first-run-journey, which each carried an
 * identical copy. No behavior change: same build-then-start, same readiness
 * probe, same teardown.
 */
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type Server } from 'node:net';

import type { TestDb } from '../db/pg-harness.js';

export interface RunningServer {
  readonly baseUrl: string;
  stop: () => Promise<void>;
}

export async function freePort(): Promise<number> {
  const probe: Server = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  if (!address || typeof address === 'string') throw new Error('could not allocate test port');
  const { port } = address;
  probe.close();
  await once(probe, 'close');
  return port;
}

export async function waitForApplication(url: string): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/login`, { redirect: 'manual' });
      if (response.status === 200) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Next test server did not become ready: ${lastError instanceof Error ? lastError.message : 'unknown error'}`);
}

/**
 * Environment for the disposable server: the spec's own database, Supabase
 * owner-provider variables removed so the operator paths run standalone.
 */
export function testServerEnvironment(t: TestDb): NodeJS.ProcessEnv {
  const environment = { ...process.env };
  delete environment.SUPABASE_URL;
  delete environment.SUPABASE_PUBLISHABLE_KEY;
  delete environment.SUPABASE_ANON_KEY;
  delete environment.NEXT_PUBLIC_SUPABASE_URL;
  delete environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete environment.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  environment.DATABASE_URL = `postgres://${t.runtimeUser}:rtpw@localhost:${process.env.TEST_PG_PORT ?? '55433'}/${t.dbName}`;
  environment.NEXT_TELEMETRY_DISABLED = '1';
  return environment;
}

/**
 * Build the app (Turbopack's dev server is OOM-prone in the 2GB CI box, so the
 * journeys always run a production build + `next start`), wait for readiness,
 * and fail fast if the server dies during boot.
 */
export async function startServer(t: TestDb): Promise<RunningServer> {
  const port = await freePort();
  // Keep the browser URL aligned with Next's normalized request host so the
  // real Origin/CSRF comparison uses one canonical origin.
  const baseUrl = `http://localhost:${port}`;
  const environment = testServerEnvironment(t);

  const build = spawnSync(process.execPath, ['./node_modules/next/dist/bin/next', 'build'], {
    cwd: process.cwd(), env: environment, stdio: 'pipe', timeout: 240_000,
  });
  if ((build.status ?? 1) !== 0) {
    throw new Error(`next build failed inside the browser journey:\n${String(build.stderr)}\n${String(build.stdout)}`);
  }

  const nextServer: ChildProcessWithoutNullStreams = spawn(process.execPath, [
    './node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port),
  ], { cwd: process.cwd(), env: environment, stdio: 'pipe' });
  let serverExited: string | null = null;
  nextServer.on('exit', (code, signal) => {
    serverExited = `next server exited — code=${String(code)} signal=${String(signal)}`;
    console.error(`\n[e2e-server exit] ${serverExited}\n`);
  });
  nextServer.stderr.on('data', () => undefined);
  nextServer.stdout.on('data', () => undefined);
  await waitForApplication(baseUrl);
  if (serverExited !== null) throw new Error(serverExited);

  return {
    baseUrl,
    stop: async () => {
      if (nextServer.exitCode !== null) return;
      nextServer.kill('SIGTERM');
      await Promise.race([once(nextServer, 'exit'), new Promise((r) => setTimeout(r, 10_000))]);
      if (nextServer.exitCode === null) nextServer.kill('SIGKILL');
    },
  };
}
