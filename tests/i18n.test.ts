import { expect, it } from 'vitest';
import { t } from '../src/i18n';

it('accorde les messages avec le nombre', () => {
  expect(t('moveCount', { count: 0 })).toBe('0 coup');
  expect(t('moveCount', { count: 1 })).toBe('1 coup');
  expect(t('moveCount', { count: 12 })).toBe('12 coups');
  expect(t('importRejected', { count: 1 })).toContain('1 ignorée (illisible ou');
});
