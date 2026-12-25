import { defineConfig } from 'vitest/config';

// Pure code only: src/core and src/data. The UI tests run with jest-expo.
export default defineConfig({
  test: {
    include: ['tests/core/**/*.test.ts', 'tests/data/**/*.test.ts'],
    environment: 'node',
    // The storage tests write thousands of commits to disk, which is slow on some computers.
    testTimeout: 60_000,
    passWithNoTests: true,
  },
});
