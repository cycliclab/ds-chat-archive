const startButton = document.querySelector('#start');
const direction = document.querySelector('#direction');
const includeThought = document.querySelector('#include-thought');
const status = document.querySelector('#status');
const openDownloadButton = document.querySelector('#open-download');
let completedDownloadId;

function logInfo(description, details = {}) {
  console.info({ description: `DS Chat Archive · ${description}`, ...details });
}

function logError(description, error) {
  console.error({ description: `DS Chat Archive · ${description}`, error: { name: error.name, message: error.message, stack: error.stack } });
}

function showCompletedDownload(result) {
  completedDownloadId = result.downloadId;
  openDownloadButton.hidden = !completedDownloadId;
  status.textContent = `已完成：${result.blockCount} 个去重文本块。请点击“打开已下载文件”。`;
}

async function showSavedStatus() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const result = await chrome.runtime.sendMessage({ type: 'getStatus', tabId: tab.id });
  if (result?.state === 'complete') showCompletedDownload(result);
  if (result?.state === 'error') status.textContent = `失败：${result.message}`;
}

showSavedStatus().catch((error) => logError('插件状态读取失败', error));

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    logInfo('插件启动输入', { tabId: tab?.id, direction: direction.value, includeThought: includeThought.checked });
    status.textContent = '正在滚动和采集，请不要切换页面…';
    const result = await chrome.runtime.sendMessage({ type: 'startCapture', tabId: tab?.id, direction: direction.value, includeThought: includeThought.checked });
    if (result?.error) throw new Error(result.error);
    logInfo('插件启动输出', result);
    showCompletedDownload(result);
  } catch (error) {
    logError('插件启动失败', error);
    status.textContent = `失败：${error.message}`;
    startButton.disabled = false;
  }
});

openDownloadButton.addEventListener('click', async () => {
  if (!completedDownloadId) return;
  openDownloadButton.disabled = true;
  try {
    // 直接由按钮点击调用，满足 Chrome 对 downloads.open 用户手势的要求。
    await chrome.downloads.open(completedDownloadId);
    logInfo('已打开下载文件', { downloadId: completedDownloadId });
    status.textContent = '已请求打开下载的 Markdown 文件。';
  } catch (error) {
    logError('打开下载文件失败', error);
    status.textContent = `打开失败：${error.message}`;
  } finally {
    openDownloadButton.disabled = false;
  }
});
