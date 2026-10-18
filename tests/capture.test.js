const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('每次滚动一个视口后采集并去重', () => {
  const source = readFileSync(join(__dirname, '..', 'capture.js'), 'utf8');

  assert.match(source, /const target = previous \+ stepDirection \* getClientHeight\(container\);/);
  assert.match(source, /Core\.appendUniqueBlocks\(known, extractVisibleBlocks\(includeThought\)\)/);
  assert.match(source, /\.fbb737a4, \.ds-message \.ds-markdown/);
  assert.doesNotMatch(source, /getClientHeight\(container\) \* 3/);
});
