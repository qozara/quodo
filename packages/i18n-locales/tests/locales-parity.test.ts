import { describe, it, expect } from 'vitest';
import { en, es } from '@quodo/i18n-locales';

function collectKeyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeyPaths(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('@quodo/i18n-locales strict en/es parity', () => {
  it('maintains 100% identical key hierarchy and non-empty strings across en and es', () => {
    const enKeys = collectKeyPaths(en as unknown as Record<string, unknown>);
    const esKeys = collectKeyPaths(es as unknown as Record<string, unknown>);
    expect(esKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(40);

    const assertNonEmptyLeaves = (node: Record<string, unknown>) => {
      for (const val of Object.values(node)) {
        if (val && typeof val === 'object') {
          assertNonEmptyLeaves(val as Record<string, unknown>);
        } else {
          expect(typeof val).toBe('string');
          expect((val as string).trim().length).toBeGreaterThan(0);
        }
      }
    };
    assertNonEmptyLeaves(en as unknown as Record<string, unknown>);
    assertNonEmptyLeaves(es as unknown as Record<string, unknown>);
  });
});
