import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    // Manual local harnesses boot a server and hold the process; they are not part of any automated run (set KAYYAL_MANUAL_HARNESS=1 to run one).
    exclude: process.env.KAYYAL_MANUAL_HARNESS === '1' ? ['node_modules/**'] : ['tests/e2e-manual/**', 'node_modules/**'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    // Real-Postgres suites deliberately bind one fixed local port and must not tear down another file's server.
    fileParallelism: false,
  },
});
