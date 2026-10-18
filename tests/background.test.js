const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

test('captureComplete 消息进入 Service Worker 时输出接收日志并完成导出响应', async () => {
  const logs = [];
  let messageListener;
  let filenameListener;
  const filenameSuggestions = [];
  let nextDownloadId = 1;
  const chrome = {
    runtime: {
      onMessage: { addListener(listener) { messageListener = listener; } },
      getContexts: async () => [],
      getURL: (path) => `chrome-extension://test/${path}`,
      sendMessage: async (message) => message.type === 'createDownloadBlobUrl' ? { downloadUrl: 'blob:test' } : { ok: true }
    },
    storage: { local: { set: async () => {} } },
    offscreen: { createDocument: async () => {} },
    downloads: {
      download: async (options) => {
        filenameListener?.({ id: nextDownloadId, url: options.url }, (suggestion) => filenameSuggestions.push(suggestion));
        return nextDownloadId++;
      },
      search: async () => [{ state: 'complete', filename: 'DeepSeek Chat Archive/test.md' }],
      onChanged: { addListener() {}, removeListener() {} },
      onDeterminingFilename: { addListener(listener) { filenameListener = listener; } }
    },
    windows: { create: async () => ({ id: 9 }) }
  };
  const context = {
    chrome,
    crypto: { randomUUID: () => 'capture-test-id' },
    console: { log: (entry) => logs.push(entry), error: (entry) => logs.push(entry) },
    setTimeout,
    clearTimeout,
    Promise
  };
  vm.runInNewContext(readFileSync(join(__dirname, '..', 'background.js'), 'utf8'), context);

  const response = await new Promise((resolve) => messageListener({
    type: 'captureComplete',
    title: '测试会话',
    filename: '测试会话.md',
    markdown: '# test',
    blockCount: 1
  }, { tab: { id: 7 } }, resolve));

  assert.ok(logs.some((entry) => entry.description === 'DS Chat Archive · captureComplete 消息已接收'));
  assert.ok(logs.some((entry) => entry.description === 'DS Chat Archive · 导出输出'));
  assert.equal(response.ok, true);
  assert.ok(filenameListener);
  assert.equal(filenameSuggestions[0].filename, 'DeepSeek Chat Archive/测试会话.md');
  assert.equal(filenameSuggestions[0].conflictAction, 'uniquify');
});
