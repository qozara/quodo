import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@quodo/domain-core': path.resolve(__dirname, 'packages/domain-core/src/index.ts'),
      '@quodo/i18n-locales': path.resolve(__dirname, 'packages/i18n-locales/src/index.ts'),
      '@quodo/cloud-providers': path.resolve(__dirname, 'packages/cloud-providers/src/index.ts'),
      '@quodo/ai-services': path.resolve(__dirname, 'packages/ai-services/src/index.ts'),
    },
  },
  test: {
    include: [
      'packages/*/tests/**/*.test.{ts,tsx}',
      'apps/webapp/tests/**/*.test.{ts,tsx}',
    ],
  },
});
