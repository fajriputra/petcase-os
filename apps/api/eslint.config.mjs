import { createBaseEslintConfig } from '@petcare/config/eslint.base.mjs';

export default [
  ...createBaseEslintConfig({
    files: ['src/**/*.ts', 'test/**/*.ts'],
  }),
  {
    files: ['src/**/*.ts', 'test/**/*.ts'],
    rules: {
      // NestJS Dependency Injection membutuhkan value import untuk emitDecoratorMetadata (design:paramtypes)
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
];
