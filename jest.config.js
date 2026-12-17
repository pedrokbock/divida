/** @type {import('jest').Config} */
module.exports = {
  projects: [
    // rules-engine: TypeScript puro, roda em Node sem nada de React Native.
    {
      displayName: 'rules-engine',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/src/core/**/*.test.ts'],
    },
    // Componentes e telas.
    {
      displayName: 'app',
      preset: 'jest-expo/android',
      testMatch: ['<rootDir>/src/**/*.test.tsx'],
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^focus-guard$': '<rootDir>/modules/focus-guard',
      },
    },
  ],
};
