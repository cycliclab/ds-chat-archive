const statuses = new Map();
const logPrefix = 'DS Chat Archive';

function logInfo(description, details = {}) {
  console.info({ description: `${logPrefix} · ${description}`, ...details });
}

function logError(description, error, details = {}) {
  console.error({ description: `${logPrefix} · ${description}`, ...details, error: { name: error.name, message: error.message, stack: error.stack } });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === 'startCapture') {
    logInfo('采集请求输入', { tabId: message.tabId, direction: message.direction, includeThought: message.includeThought });
    startCapture(message.tabId, message.direction, message.includeThought)
      .then((result) => {
        logInfo('采集请求输出', result);
        respond(result);
      })
      .catch((error) => {
        if (message.tabId) statuses.set(message.tabId, { state: 'error', message: error.message });
        logError('采集请求失败', error, { tabId: message.tabId });
        respond({ error: error.message });
      });
    return true;
  }
  if (message.type === 'captureComplete') {
    logInfo('导出输入', { title: message.title, filename: message.filename, blockCount: message.blockCount, markdownLength: message.markdown?.length || 0 });
    saveAndOpen(message, sender.tab?.id)
      .then((result) => {
        logInfo('导出输出', result);
        respond(result);
      })
      .catch((error) => {
        if (sender.tab?.id) statuses.set(sender.tab.id, { state: 'error', message: error.message });
        logError('导出失败', error, { tabId: sender.tab?.id });
        respond({ error: error.message });
      });
    return true;
  }
  if (message.type === 'getStatus') respond(statuses.get(message.tabId) || { state: 'idle' });
});

async function startCapture(tabId, direction, includeThought) {
  if (!tabId) throw new Error('找不到当前标签页');
  statuses.set(tabId, { state: 'running', direction });
  await chrome.scripting.executeScript({ target: { tabId }, files: ['core.js', 'capture.js'] });
  const response = await chrome.tabs.sendMessage(tabId, { type: 'startCapture', direction, includeThought });
  if (response?.error) throw new Error(response.error);
  return response;
}

async function saveAndOpen(message, tabId) {
  const captureId = crypto.randomUUID();
  await chrome.storage.local.set({ [`capture:${captureId}`]: { title: message.title, markdown: message.markdown } });
  logInfo('导出内容已保存', { captureId });
  // Manifest V3 Service Worker 不支持 URL.createObjectURL，直接使用下载 API 支持的 data URL。
  const downloadUrl = `data:text/markdown;charset=utf-8,${encodeURIComponent(message.markdown)}`;
  const downloadId = await chrome.downloads.download({ url: downloadUrl, filename: `DeepSeek Chat Archive/${message.filename}`, saveAs: false, conflictAction: 'uniquify' });
  logInfo('下载任务已创建', { downloadId, filename: message.filename });
  const viewerTab = await chrome.tabs.create({ url: `${chrome.runtime.getURL('viewer.html')}?capture=${encodeURIComponent(captureId)}`, active: true });
  const result = { ok: true, captureId, downloadId, viewerTabId: viewerTab.id };
  if (tabId) statuses.set(tabId, { state: 'complete', blockCount: message.blockCount, downloadId, viewerTabId: viewerTab.id });
  return result;
}
