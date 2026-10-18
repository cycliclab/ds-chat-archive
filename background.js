const statuses = new Map();
const logPrefix = 'DS Chat Archive';
const offscreenPath = 'offscreen.html';
let creatingOffscreen;
const pendingDownloadFilenames = new Map();

function logInfo(description, details = {}) {
  console.log({ description: `${logPrefix} · ${description}`, ...details });
}

function logError(description, error, details = {}) {
  console.error({ description: `${logPrefix} · ${description}`, ...details, error: { name: error.name, message: error.message, stack: error.stack } });
}

chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
  const filename = pendingDownloadFilenames.get(downloadItem.url);
  if (!filename) {
    suggest();
    return;
  }
  pendingDownloadFilenames.delete(downloadItem.url);
  logInfo('下载文件名建议', { downloadId: downloadItem.id, filename });
  suggest({ filename, conflictAction: 'uniquify' });
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === 'captureComplete') {
    logInfo('captureComplete 消息已接收', {
      senderTabId: sender.tab?.id,
      title: message.title,
      filename: message.filename,
      blockCount: message.blockCount,
      markdownLength: message.markdown?.length || 0
    });
  }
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
    saveDownload(message, sender.tab?.id)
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

async function waitForDownload(downloadId) {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => finish(reject, new Error('等待下载完成超时')), 30000);
    const listener = (delta) => {
      if (delta.id !== downloadId || !delta.state) return;
      if (delta.state.current === 'complete') finish(resolve, chrome.downloads.search({ id: downloadId }).then(([item]) => item));
      if (delta.state.current === 'interrupted') finish(reject, new Error(`下载失败：${delta.error?.current || '未知错误'}`));
    };
    function finish(callback, value) {
      clearTimeout(timeoutId);
      chrome.downloads.onChanged.removeListener(listener);
      callback(value);
    }
    chrome.downloads.onChanged.addListener(listener);
    chrome.downloads.search({ id: downloadId })
      .then(([item]) => {
        if (item?.state === 'complete') finish(resolve, item);
        if (item?.state === 'interrupted') finish(reject, new Error(`下载失败：${item.error || '未知错误'}`));
      })
      .catch((error) => finish(reject, error));
  });
}

async function ensureOffscreenDocument() {
  const url = chrome.runtime.getURL(offscreenPath);
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] });
  if (contexts.length) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: offscreenPath,
      reasons: ['BLOBS'],
      justification: '为 Markdown 下载创建并释放临时 Blob URL'
    }).finally(() => {
      creatingOffscreen = null;
    });
  }
  await creatingOffscreen;
}

async function createDownloadBlobUrl(markdown) {
  await ensureOffscreenDocument();
  const response = await chrome.runtime.sendMessage({ type: 'createDownloadBlobUrl', target: 'offscreen', markdown });
  if (typeof response?.downloadUrl !== 'string' || !response.downloadUrl.startsWith('blob:')) {
    throw new Error('无法创建下载数据地址');
  }
  return response.downloadUrl;
}

async function saveDownload(message, tabId) {
  const captureId = crypto.randomUUID();
  await chrome.storage.local.set({ [`capture:${captureId}`]: { title: message.title, markdown: message.markdown } });
  logInfo('浮窗预览内容已保存', { captureId, markdownLength: message.markdown.length });
  const downloadUrl = await createDownloadBlobUrl(message.markdown);
  const downloadFilename = `DeepSeek Chat Archive/${message.filename}`;
  pendingDownloadFilenames.set(downloadUrl, downloadFilename);
  let downloadId;
  let download;
  try {
    downloadId = await chrome.downloads.download({ url: downloadUrl, filename: downloadFilename, saveAs: false, conflictAction: 'uniquify' });
    logInfo('下载任务已创建', { downloadId, filename: message.filename });
    download = await waitForDownload(downloadId);
  } finally {
    pendingDownloadFilenames.delete(downloadUrl);
    chrome.runtime.sendMessage({ type: 'revokeDownloadBlobUrl', target: 'offscreen', downloadUrl }).catch(() => {});
  }
  let previewWindowId;
  let previewError;
  try {
    const previewWindow = await chrome.windows.create({
      url: `${chrome.runtime.getURL('viewer.html')}?capture=${encodeURIComponent(captureId)}`,
      type: 'popup',
      width: 900,
      height: 720
    });
    previewWindowId = previewWindow?.id;
    logInfo('浮窗预览已自动打开', { captureId, windowId: previewWindowId });
  } catch (error) {
    previewError = error.message;
    logError('浮窗预览自动打开失败', error, { captureId });
  }
  const result = { ok: true, title: message.title, captureId, downloadId, filename: download.filename, previewWindowId, previewError };
  if (tabId) statuses.set(tabId, { state: 'complete', title: message.title, blockCount: message.blockCount, captureId, downloadId, filename: download.filename, previewWindowId, previewError });
  return result;
}
