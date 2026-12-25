module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['**/tests/ui/**/*.test.{ts,tsx}'],
  // With an empty cache, as on GitHub, the first test also waits for all of React Native to be compiled.
  testTimeout: 120_000,
  passWithNoTests: true,
};
