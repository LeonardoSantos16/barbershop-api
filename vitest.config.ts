import { defineConfig } from 'vitest/config';

const fullCoverage = {
  lines: 100,
  statements: 100,
  functions: 100,
  branches: 100,
};

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.int.test.ts'],
          globalSetup: ['src/testing/global-setup.ts'],
          testTimeout: 15_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // main.ts is the process entrypoint (bootstrap only), not exercised by tests.
      exclude: [
        'src/**/*.test.ts',
        'src/main.ts',
        'src/testing/**',
        'src/db/migrations/**',
        'src/db/seeds/**',
      ],
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 80,
        'src/domain/**': fullCoverage,
      },
    },
  },
});
