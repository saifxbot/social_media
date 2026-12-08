import assert from 'node:assert/strict';
import test from 'node:test';
import { formatBirthDateLong, formatBirthDateNumeric } from '@/lib/formatBirthDate';

test('numeric and long formats agree on the same UTC calendar day', () => {
  const iso = '1901-01-11T00:00:00.000Z';
  assert.equal(formatBirthDateNumeric(iso), '11.01.1901');
  assert.equal(formatBirthDateLong(iso), 'January 11, 1901');
});

test('date-only strings are not shifted by local timezone', () => {
  assert.equal(formatBirthDateNumeric('1901-01-11'), '11.01.1901');
  assert.equal(formatBirthDateLong('1901-01-11'), 'January 11, 1901');
});

test('empty values return empty / are handled by callers', () => {
  assert.equal(formatBirthDateNumeric(null), '');
  assert.equal(formatBirthDateLong(undefined), '');
});
