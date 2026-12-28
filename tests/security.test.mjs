import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, publicMember } from '../backend/security.mjs';

test('password hashes are salted and reject incorrect passwords', () => {
  const first = hashPassword('Regression-password!');
  assert.notEqual(first, hashPassword('Regression-password!'));
  assert.equal(verifyPassword('Regression-password!', first), true);
  assert.equal(verifyPassword('incorrect', first), false);
  assert.equal(verifyPassword('anything', undefined), false);
});

test('member serialization never includes credentials', () => {
  assert.deepEqual(publicMember({id:'one', passwordHash:'secret', temporaryPassword:'secret'}), {id:'one'});
});
