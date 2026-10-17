const statuses = new Map();
const logPrefix = '[DS Chat Archive]';

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === 'startCapture') {
    console.info(`${logPrefix} capture:start input`, { tabId: message.tabId, direction: message.direction, includeThought: message.includeThought });
    startCapture(message.tabId, message.direction, message.includeThought)
      .then((result) => {
        console.info(`${logPrefix} capture:start output`, result);
        respond(result);
      })
      .catch((error) => {
        if (message.tabId) statuses.set(message.tabId, { state: 'error', message: error.message });
        console.error(`${logPrefix} capture:start failed`, error);
        respond({ error: error.message });
      });
    return true;
  }
  if (message.type === 'captureComplete') {
    console.info(`${logPrefix} export input`, { title: message.title, filename: message.filename, blockCount: message.blockCount, markdownLength: message.markdown?.length || 0 });
    saveAndOpen(message, sender.tab?.id)
      .then((result) => {
        console.info(`${logPrefix} export output`, result);
        respond(result);
      })
      .catch((error) => {
        if (sender.tab?.id) statuses.set(sender.tab.id, { state: 'error', message: error.message });
        console.error(`${logPrefix} export failed`, error);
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
  console.info(`${logPrefix} export storage saved`, { captureId });
  const blob = new Blob([message.markdown], { type: 'text/markdown;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  let downloadId;
  try {
    downloadId = await chrome.downloads.download({ url: objectUrl, filename: `DeepSeek Chat Archive/${message.filename}`, saveAs: false, conflictAction: 'uniquify' });
    console.info(`${logPrefix} export download created`, { downloadId, filename: message.filename });
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  const viewerTab = await chrome.tabs.create({ url: `${chrome.runtime.getURL('viewer.html')}?capture=${encodeURIComponent(captureId)}`, active: true });
  const result = { ok: true, captureId, downloadId, viewerTabId: viewerTab.id };
  if (tabId) statuses.set(tabId, { state: 'complete', blockCount: message.blockCount, downloadId, viewerTabId: viewerTab.id });
  return result;
}
