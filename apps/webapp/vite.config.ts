import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  qozaraPwaVersionPlugin,
  PWA_VERSION_GLOB_IGNORES,
  createAgentManifestFields,
} from '@qozara/pwa-kit/vite';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawAiProxyUrl = (env.VITE_AI_PROXY_URL || process.env.VITE_AI_PROXY_URL || 'https://ai.qozara.org').trim();
  let cspAiDomain = 'https://ai.qozara.org';
  try {
    cspAiDomain = new URL(rawAiProxyUrl).origin;
  } catch {
    // Keep default ai.qozara.org origin
  }

  return {
    resolve: {
      alias: {
        '@quodo/domain-core': path.resolve(__dirname, '../../packages/domain-core/src/index.ts'),
        '@quodo/i18n-locales': path.resolve(__dirname, '../../packages/i18n-locales/src/index.ts'),
        '@quodo/cloud-providers': path.resolve(__dirname, '../../packages/cloud-providers/src/index.ts'),
        '@quodo/ai-services': path.resolve(__dirname, '../../packages/ai-services/src/index.ts'),
      },
    },
    plugins: [
      {
        name: 'quodo-csp-injector',
        transformIndexHtml(html) {
          return html.replace('__VITE_CSP_AI_DOMAIN__', cspAiDomain);
        },
      },
      react(),
      tailwindcss(),
      qozaraPwaVersionPlugin({ defineKey: '__APP_VERSION__' }),
      VitePWA({
        registerType: 'prompt',
        manifest: {
          name: 'Quodo (Canary)',
          short_name: 'Quodo',
          description: 'Qozara Canary Local-First AI Task Manager',
          theme_color: '#09090b',
          background_color: '#09090b',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: 'icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
          ...createAgentManifestFields(),
        },
        workbox: {
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}'],
          globIgnores: [...PWA_VERSION_GLOB_IGNORES],
          navigateFallback: 'index.html',
        },
      }),
    ],
    esbuild: {
      target: 'es2022',
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'es2022',
      },
    },
    server: {
      port: 5175,
      strictPort: true,
    },
    build: {
      target: 'es2022',
    },
  };
});
