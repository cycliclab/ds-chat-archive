const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('本地 Markdown 按钮仅接受 md 文件并复用浮窗预览', () => {
  const html = readFileSync(join(__dirname, '..', 'popup.html'), 'utf8');
  const source = readFileSync(join(__dirname, '..', 'popup.js'), 'utf8');

  assert.match(html, /id="open-local-markdown"/);
  assert.match(html, /id="local-markdown-file"[^>]+accept="\.md,text\/markdown"/);
  assert.match(source, /file\.name\.toLowerCase\(\)\.endsWith\('\.md'\)/);
  assert.match(source, /await file\.text\(\)/);
  assert.match(source, /chrome\.storage\.local\.set/);
  assert.match(source, /viewer\.html\?capture=/);
  assert.match(source, /chrome\.windows\.create/);
});
