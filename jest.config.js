/** @type {import('jest').Config} */
module.exports = {
  projects: [
    // rules-engine: TypeScript puro, roda em Node sem nada de React Native.
    {
      displayName: 'rules-engine',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/src/core/**/*.test.ts'],
    },
    // Casos de uso, dados, sync e notificações (.test.ts fora do rules-engine). Dependências
    // de plataforma (expo-sqlite, focus-guard, expo-notifications) entram com jest.mock.
    {
      displayName: 'features',
      preset: 'jest-expo/node',
      // Padrões separados em vez de chaves {features,data,sync}, que não casam no Windows.
      testMatch: [
        '<rootDir>/src/features/**/*.test.ts',
        '<rootDir>/src/data/**/*.test.ts',
        '<rootDir>/src/sync/**/*.test.ts',
        '<rootDir>/src/constants/**/*.test.ts',
        '<rootDir>/src/components/ui/**/*.test.ts',
        '<rootDir>/plugins/**/*.test.js',
      ],
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^focus-guard$': '<rootDir>/modules/focus-guard',
      },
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
