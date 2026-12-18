import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/dist',
    '**/dist-lambda',
    '**/cdk.out',
    '**/coverage',
    '**/playwright-report',
    '**/test-results',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: [
      'apps/api/**/*.ts',
      'infra/**/*.ts',
      'apps/web/playwright.config.ts',
      'apps/web/e2e/**/*.ts',
      '**/*.{js,cjs,mjs}',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.spec.ts', '**/*.test.{ts,tsx}', 'apps/api/test/**/*.ts'],
    languageOptions: { globals: globals.jest },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  prettier,
]);
