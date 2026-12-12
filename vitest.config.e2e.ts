import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 180_000,
    // Each file starts its own in-memory MongoDB; keep a few at a time.
    maxWorkers: 4,
  },
});
