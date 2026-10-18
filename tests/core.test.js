const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

test('appendUniqueBlocks 按角色与规范化文本去重', () => {
  const result = Core.appendUniqueBlocks(new Set(), [
    { role: 'assistant', markdown: '第一段\n\n内容' },
    { role: 'assistant', markdown: '第一段\n内容' },
    { role: 'user', markdown: '第一段\n内容' }
  ]);
  assert.equal(result.added.length, 2);
  assert.equal(result.known.size, 2);
});

test('buildMarkdown 补齐标题、元数据、角色标记和分隔符', () => {
  const markdown = Core.buildMarkdown({
    title: 'Example',
    url: 'https://example.test',
    capturedAt: '2026-10-17T00:00:00.000Z',
    blocks: [{ role: 'user', markdown: 'Hello' }, { role: 'assistant', markdown: 'World' }]
  });
  assert.match(markdown, /^# Example/m);
  assert.match(markdown, /\[USER_PROMPT\]\n\nHello\n\n\[\/USER_PROMPT\]/);
  assert.match(markdown, /\[DEEPSEEK_RESPONSE\]\n\nWorld\n\n\[\/DEEPSEEK_RESPONSE\]/);
  assert.doesNotMatch(markdown, /^## (?:User|Assistant|Content)$/m);
  assert.match(markdown, /\n---\n/);
});

test('filenameFromTitle 移除文件系统非法字符', () => {
  assert.match(Core.filenameFromTitle('a/b:c?d'), /^a-b-c-d-\d{4}-\d{2}-\d{2}T/);
});

test('filenameFromTitle 保留会话标题作为文件名前缀', () => {
  assert.match(Core.filenameFromTitle('我的 DeepSeek 会话'), /^我的 DeepSeek 会话-\d{4}-\d{2}-\d{2}T.*\.md$/);
});

test('isConversationTitle 排除页面控件文案', () => {
  assert.equal(Core.isConversationTitle('下载'), false);
  assert.equal(Core.isConversationTitle('分享'), false);
  assert.equal(Core.isConversationTitle('实际会话标题'), true);
});

test('combineAssistantMarkdown 默认保留并标记助手思维链', () => {
  const included = Core.combineAssistantMarkdown('Final answer', 'Reasoning steps', true);
  assert.match(included, /\[DEEPSEEK_REASONING\]/);
  assert.match(included, /Reasoning steps/);
  assert.match(included, /\[DEEPSEEK_ANSWER\]/);
  assert.equal(Core.combineAssistantMarkdown('Final answer', 'Reasoning steps', false), 'Final answer');
});
