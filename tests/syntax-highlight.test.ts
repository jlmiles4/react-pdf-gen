import assert from 'node:assert/strict';
import test from 'node:test';

import { tokenize } from '../src/utils/syntaxHighlight';

test('escaped backticks do not close multiline template strings', () => {
  const lines = tokenize('const text = `hello\\`\nworld`; const done = true;');
  assert.deepEqual(lines[1][0], { text: 'world`', type: 'string' });
  assert.ok(lines[1].some((token) => token.text === 'const' && token.type === 'keyword'));
});

test('a backtick after an even run of backslashes closes a template', () => {
  const lines = tokenize('const text = `hello\\\\`\nconst done = true;');
  assert.ok(lines[1].some((token) => token.text === 'const' && token.type === 'keyword'));
});
