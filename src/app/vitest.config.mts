import { defineConfig } from 'vitest/config';

// Pure code only: src/core and src/data. The UI tests run with jest-expo.
export default defineConfig({
  test: {
    include: ['tests/core/**/*.test.ts', 'tests/data/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
  },
});
