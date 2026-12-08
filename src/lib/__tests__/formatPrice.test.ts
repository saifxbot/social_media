import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_MARKETPLACE_PRICE, sanitizeAmountInput, toCappedAmountString, toPlainAmountString } from '@/lib/formatPrice';

test('toPlainAmountString never uses scientific notation for huge amounts', () => {
  assert.equal(toPlainAmountString(0), '0');
  assert.equal(toPlainAmountString(4500), '4500');
  assert.equal(toPlainAmountString(4500.5), '4500.5');
  assert.equal(toPlainAmountString(1e21).includes('e'), false);
  assert.equal(toPlainAmountString(1.0000000000000012e22).includes('e'), false);
  assert.match(toPlainAmountString(1e21), /^\d+$/);
  assert.match(toPlainAmountString(1.0000000000000012e22), /^\d+$/);
});

test('toPlainAmountString returns empty for non-finite values', () => {
  assert.equal(toPlainAmountString(Number.NaN), '');
  assert.equal(toPlainAmountString(Number.POSITIVE_INFINITY), '');
});

test('toCappedAmountString clamps huge amounts instead of using scientific notation', () => {
  assert.equal(toCappedAmountString(1.0000000000000012e22), String(MAX_MARKETPLACE_PRICE));
  assert.equal(toCappedAmountString(4500), '4500');
  assert.equal(toCappedAmountString(-12), '0');
});

test('sanitizeAmountInput rejects scientific notation and letters', () => {
  assert.equal(sanitizeAmountInput('1.0000000000000012e+22'), null);
  assert.equal(sanitizeAmountInput('abc'), null);
  assert.equal(sanitizeAmountInput('12.345'), null);
  assert.equal(sanitizeAmountInput('1,000'), '1000');
  assert.equal(sanitizeAmountInput('12.5'), '12.5');
  assert.equal(sanitizeAmountInput(''), '');
  assert.equal(sanitizeAmountInput(String(MAX_MARKETPLACE_PRICE)), '1000000000');
});
