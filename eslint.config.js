// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

// Pacotes de plataforma que o rules-engine NÃO pode importar (PROJETO.md, seção 6).
const platformImports = [
  'react',
  'react-native',
  'react-native-*',
  'expo',
  'expo-*',
  '@expo/*',
  'drizzle-orm',
  'drizzle-orm/*',
  'focus-guard',
  'node:*',
  'fs',
  'path',
];

module.exports = defineConfig([
  expoConfig,
  prettierRecommended,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', 'modules/*/android/*', 'coverage/*', 'drizzle/*'],
  },
  {
    files: ['src/core/rules-engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: platformImports,
              message: 'O rules-engine é TypeScript puro: sem imports de plataforma.',
            },
            {
              group: ['@/*', '../../*'],
              message: 'O rules-engine não importa código de fora da própria pasta.',
            },
          ],
        },
      ],
    },
  },
]);
