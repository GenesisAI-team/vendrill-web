import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { domainImports, nonDomainDirectories } from './scripts/conversation-domain-rule.mjs';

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
    files: ['packages/conversation/src/**/*.{js,mjs,cjs,ts,mts,cts}'],
    ignores: [
      `**/{${nonDomainDirectories.join(',')}}/**`,
      '**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
    ],
    plugins: { conversation: { rules: { 'domain-imports': domainImports } } },
    rules: { 'conversation/domain-imports': 'error' },
  },
  {
    files: ['scripts/check-tsr.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
);
