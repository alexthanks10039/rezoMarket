import test from 'node:test';
import assert from 'node:assert/strict';
import { cssUrl } from '../../src/safe-url.js';

test('CSS URL value remains quoted when URL contains CSS delimiters', () => {
  const payload = "https://cdn.example/image.png');background:url(https://attacker.example/x)";
  const value = cssUrl(payload);
  assert.equal(value, `url(${JSON.stringify(payload)})`);
  assert.match(value, /^url\("https:\/\//);
  assert.ok(value.startsWith('url("'));
  assert.ok(value.endsWith('")'));
});

test('CSS URL serialization escapes quotes and line breaks', () => {
  const value = cssUrl('https://cdn.example/a"b\nnext.png');
  assert.ok(value.includes('\\\"'));
  assert.ok(value.includes('\\n'));
});
