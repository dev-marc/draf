module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['<rootDir>/tests/ui/**/*.test.{ts,tsx}'],
  // With an empty cache the first test also waits for all of React Native to be compiled.
  testTimeout: 30_000,
  passWithNoTests: true,
};
