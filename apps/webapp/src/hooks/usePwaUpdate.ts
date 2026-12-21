import {
  configurePwaUpdate,
  registerPwaServiceWorker as baseRegisterPwaServiceWorker,
  resetPwaUpdateManager,
  usePwaUpdate as useBasePwaUpdate,
  type RegisterSWFn,
} from '@qozara/pwa-kit/update';

declare const __APP_VERSION__: string | undefined;

export const VISIBILITY_UPDATE_COOLDOWN_MS = 60 * 60 * 1000;

let isConfigured = false;
let activeGeneration = 0;

export function getQuodoAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
}

export function ensureQuodoPwaConfigured(): void {
  if (!isConfigured) {
    const gen = ++activeGeneration;
    configurePwaUpdate({
      currentVersion: getQuodoAppVersion(),
      visibilityCooldownMs: VISIBILITY_UPDATE_COOLDOWN_MS,
      onReload: () => {
        if (gen !== activeGeneration) return;
        if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
          try {
            window.location.reload();
          } catch {
            // Ignore jsdom unimplemented reload errors
          }
        }
      },
    });
    isConfigured = true;
  }
}

export function resetQuodoPwaUpdateState(): void {
  activeGeneration += 1;
  resetPwaUpdateManager();
  isConfigured = false;
  ensureQuodoPwaConfigured();
}

export function registerQuodoServiceWorker(registerSWImpl: RegisterSWFn): () => void {
  ensureQuodoPwaConfigured();
  return baseRegisterPwaServiceWorker(registerSWImpl);
}

export function useQuodoPwaUpdate() {
  ensureQuodoPwaConfigured();
  return useBasePwaUpdate();
}
