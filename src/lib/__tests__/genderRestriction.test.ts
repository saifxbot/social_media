import assert from 'node:assert/strict';
import test from 'node:test';
import { Gender } from '@prisma/client';
import { evaluateGenderInteraction } from '@/lib/genderRestriction';

const user = (gender: Gender | null, isVerifiedChannelOwner = false) => ({ gender, isVerifiedChannelOwner });

test('allows same-gender personal accounts', () => {
  assert.equal(evaluateGenderInteraction(user(Gender.MALE), user(Gender.MALE)).isAllowed, true);
});

test('denies opposite-gender personal accounts', () => {
  assert.equal(evaluateGenderInteraction(user(Gender.MALE), user(Gender.FEMALE)).isAllowed, false);
});

test('denies personal interaction when either gender is missing', () => {
  assert.equal(evaluateGenderInteraction(user(null), user(Gender.FEMALE)).isAllowed, false);
});

test('allows interaction when either account is a verified channel owner', () => {
  assert.equal(evaluateGenderInteraction(user(Gender.MALE), user(Gender.FEMALE, true)).isAllowed, true);
});

test('denies interaction when either user does not exist', () => {
  assert.equal(evaluateGenderInteraction(null, user(Gender.FEMALE)).isAllowed, false);
});
