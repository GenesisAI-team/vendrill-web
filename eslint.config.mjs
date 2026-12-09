import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/{coverage,reports,dist,build,.stryker-tmp}/']),
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,mts,cts}'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ['scripts/check-tsr.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
);
