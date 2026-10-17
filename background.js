const statuses = new Map();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === 'startCapture') {
    startCapture(message.tabId, message.direction, message.includeThought).then(respond).catch((error) => respond({ error: error.message }));
    return true;
  }
  if (message.type === 'captureComplete') {
    saveAndOpen(message, sender.tab?.id).then(respond).catch((error) => respond({ error: error.message }));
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
  const blob = new Blob([message.markdown], { type: 'text/markdown;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  try {
    await chrome.downloads.download({ url: objectUrl, filename: `DeepSeek Chat Archive/${message.filename}`, saveAs: false, conflictAction: 'uniquify' });
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  if (tabId) statuses.set(tabId, { state: 'complete', blockCount: message.blockCount });
  await chrome.tabs.create({ url: `${chrome.runtime.getURL('viewer.html')}?capture=${encodeURIComponent(captureId)}` });
  return { ok: true };
}
