import { en, type QuodoDictionary } from './en.js';
import { es } from './es.js';

export { en, es, type QuodoDictionary };

export type SupportedLocale = 'en' | 'es';

export const dictionaries: Record<SupportedLocale, QuodoDictionary> = {
  en,
  es,
};

export function resolveSupportedLocale(preferred: 'en' | 'es' | 'system'): SupportedLocale {
  if (preferred === 'en' || preferred === 'es') {
    return preferred;
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('es')) {
    return 'es';
  }
  return 'en';
}
