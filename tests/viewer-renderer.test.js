const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const createDOMPurify = require('dompurify');
const hljs = require('highlight.js/lib/common');
const { createMarkdownRenderer, prepareCollapsibleBlocks } = require('../viewer-renderer.js');

async function renderer() {
  const [{ Marked }, { markedHighlight }] = await Promise.all([
    import('marked'),
    import('marked-highlight')
  ]);
  const window = new JSDOM('').window;
  const DOMPurify = createDOMPurify(window);
  return createMarkdownRenderer({
    Marked,
    markedHighlight,
    hljs,
    sanitize: (html) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })
  });
}

test('渲染 GFM 表格、任务列表和代码高亮', async () => {
  const renderMarkdown = await renderer();
  const html = renderMarkdown([
    '# Conversation',
    '',
    '| A | B |',
    '| - | - |',
    '| 1 | 2 |',
    '',
    '- [x] archived',
    '',
    '```javascript',
    'const value = true;',
    '```'
  ].join('\n'));

  assert.match(html, /<table>/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /hljs-keyword/);
});

test('清除脚本、事件属性和危险链接', async () => {
  const renderMarkdown = await renderer();
  const html = renderMarkdown('<img src="x" onerror="alert(1)"><script>alert(1)</script>\n\n[bad](javascript:alert(1))');

  assert.doesNotMatch(html, /onerror/i);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /javascript:/i);
});

test('未知代码语言安全降级为纯文本', async () => {
  const renderMarkdown = await renderer();
  const html = renderMarkdown('```unknown-language\n<unsafe>\n```');

  assert.match(html, /language-unknown-language/);
  assert.match(html, /&lt;unsafe&gt;/);
});

test('将会话角色与思考链标记转换为可独立折叠的块', async () => {
  const renderMarkdown = await renderer();
  const dom = new JSDOM('<main id="content"></main>');
  const content = dom.window.document.querySelector('#content');
  content.innerHTML = renderMarkdown([
    '[USER_PROMPT]', 'Question', '[/USER_PROMPT]', '',
    '[DEEPSEEK_RESPONSE]', '[DEEPSEEK_REASONING]', 'Reasoning', '[/DEEPSEEK_REASONING]', '',
    '[DEEPSEEK_ANSWER]', 'Answer', '[/DEEPSEEK_ANSWER]', '[/DEEPSEEK_RESPONSE]', '',
    '[USER_PROMPT]', 'Follow-up', '[/USER_PROMPT]', '',
    '[DEEPSEEK_RESPONSE]', 'Second answer', '[/DEEPSEEK_RESPONSE]'
  ].join('\n\n'));

  const count = prepareCollapsibleBlocks(content);
  const blocks = [...content.querySelectorAll('details.conversation-block')];
  assert.equal(count, 6);
  assert.equal(blocks.length, 6);
  assert.deepEqual(blocks.map((block) => block.querySelector(':scope > summary').textContent), [
    '第 1 轮 · 用户提问',
    '第 1 轮 · LLM 回复',
    '第 1 轮 · LLM 思考链',
    '第 1 轮 · LLM 最终答案',
    '第 2 轮 · 用户提问',
    '第 2 轮 · LLM 回复'
  ]);
  assert.deepEqual(blocks.map((block) => block.dataset.round), ['1', '1', '1', '1', '2', '2']);
  assert.ok(blocks.every((block) => block.open));
  assert.equal(blocks[1].querySelectorAll(':scope > .conversation-block-body > details').length, 2);
  blocks[0].open = false;
  assert.equal(blocks[0].open, false);
  assert.doesNotMatch(content.textContent, /\[\/?(?:USER_PROMPT|DEEPSEEK_RESPONSE|DEEPSEEK_REASONING|DEEPSEEK_ANSWER)\]/);
});
