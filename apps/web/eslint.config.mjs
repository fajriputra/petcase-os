import { createBaseEslintConfig } from '@petcare/config/eslint.base.mjs';

export default createBaseEslintConfig({
  files: ['src/**/*.{ts,tsx}'],
});
