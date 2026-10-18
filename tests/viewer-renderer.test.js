const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const createDOMPurify = require('dompurify');
const hljs = require('highlight.js/lib/common');
const { createMarkdownRenderer } = require('../viewer-renderer.js');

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
