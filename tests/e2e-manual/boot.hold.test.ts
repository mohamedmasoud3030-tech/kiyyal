// MANUAL LOCAL HARNESS — not for CI. Boots real PG + seed + next start on a
// fixed port and holds the process so screenshot scripts can drive it.
import { writeFileSync } from 'node:fs';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { describe, it } from 'vitest';
import { hashPin } from '../../src/auth/hash.js';
import { freshRealDatabase, seedYard, type TestDb } from '../db/pg-harness.js';

const PORT = 57321;

describe('manual boot hold', () => {
  it('boots and holds', async () => {
    const t: TestDb = await freshRealDatabase();
    const operator = await seedYard(t.admin, 'لقطات', await hashPin('4271'));
    const loginCode = (await t.admin.query<{ operator_login_code: string }>(
      'SELECT operator_login_code FROM app.yards WHERE id = $1', [operator.yardId],
    )).rows[0]!.operator_login_code;
    const environment = { ...process.env };
    delete environment.SUPABASE_URL;
    delete environment.SUPABASE_PUBLISHABLE_KEY;
    delete environment.SUPABASE_ANON_KEY;
    delete environment.NEXT_PUBLIC_SUPABASE_URL;
    delete environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete environment.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    environment.DATABASE_URL = `postgres://${t.runtimeUser}:rtpw@localhost:${process.env.TEST_PG_PORT ?? '55433'}/${t.dbName}`;
    environment.NEXT_TELEMETRY_DISABLED = '1';
    const server: ChildProcessWithoutNullStreams = spawn(process.execPath,
      ['./node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(PORT)],
      { cwd: process.cwd(), env: environment, stdio: 'pipe' });
    server.stderr.on('data', () => undefined);
    server.stdout.on('data', () => undefined);
    const baseUrl = `http://localhost:${PORT}`;
    const deadline = Date.now() + 120_000;
    for (;;) {
      try {
        if ((await fetch(`${baseUrl}/login`, { redirect: 'manual' })).status === 200) break;
      } catch { /* not ready */ }
      if (Date.now() > deadline) throw new Error('server not ready');
      await new Promise((r) => setTimeout(r, 250));
    }
    writeFileSync('/tmp/kiyyal-live.json', JSON.stringify({ baseUrl, loginCode }));
    console.log('LIVE', baseUrl);
    await new Promise((r) => setTimeout(r, 20 * 60 * 1000));
  }, 25 * 60 * 1000);
});
