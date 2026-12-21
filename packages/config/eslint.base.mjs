import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';

/**
 * Konfigurasi dasar ESLint 9 (flat config) bersama untuk seluruh paket dan aplikasi PetCare OS.
 */
export function createBaseEslintConfig({ files = ['**/*.{ts,tsx,mts,cts}'], ignores = [] } = {}) {
  return [
    {
      ignores: [
        '**/dist/**',
        '**/.next/**',
        '**/node_modules/**',
        '**/coverage/**',
        '**/generated/**',
        ...ignores,
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    eslintConfigPrettier,
    {
      files,
      languageOptions: {
        globals: {
          ...globals.node,
          ...globals.es2023,
        },
      },
      rules: {
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
        ],
        'no-console': 'error',
      },
    },
  ];
}
