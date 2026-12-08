// Tests for the id check used on every /:id route. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const { isValidId } = require('./ids');

test('real ids are accepted', () => {
  for (const id of ['1', '7', '240', '2147483647']) assert.ok(isValidId(id), id);
});

test('anything that cannot be a real id is rejected', () => {
  for (const id of ['abc', 'null', 'undefined', '0', '-1', '1.5', '07', '1e3', ' 1', '2147483648', '99999999999']) {
    assert.ok(!isValidId(id), id);
  }
});
