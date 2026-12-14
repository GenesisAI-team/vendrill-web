import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import {
  domainImports,
  generatedDirectories,
  nonProductionGlobs,
} from './scripts/conversation-domain-rule.mjs';

const conversationDomain = 'packages/conversation/src/domain';

export default defineConfig(
  globalIgnores([`**/{${generatedDirectories.join(',')}}/`]),
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{ts,mts,cts}'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: [`${conversationDomain}/**/*.{js,mjs,cjs,ts,mts,cts}`],
    ignores: nonProductionGlobs,
    plugins: { conversation: { rules: { 'domain-imports': domainImports } } },
    rules: { 'conversation/domain-imports': ['error', conversationDomain] },
  },
  {
    files: ['scripts/check-tsr.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
);
