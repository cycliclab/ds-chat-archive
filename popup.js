const startButton = document.querySelector('#start');
const direction = document.querySelector('#direction');
const includeThought = document.querySelector('#include-thought');
const status = document.querySelector('#status');
const filename = document.querySelector('#filename');
const openDownloadButton = document.querySelector('#open-download');
const openPreviewButton = document.querySelector('#open-preview');
const openLocalMarkdownButton = document.querySelector('#open-local-markdown');
const localMarkdownFile = document.querySelector('#local-markdown-file');
let completedDownloadId;
let completedCaptureId;

function logInfo(description, details = {}) {
  console.info({ description: `DS Chat Archive · ${description}`, ...details });
}

function logError(description, error) {
  console.error({ description: `DS Chat Archive · ${description}`, error: { name: error.name, message: error.message, stack: error.stack } });
}

function showCompletedDownload(result) {
  completedDownloadId = result.downloadId;
  completedCaptureId = result.captureId;
  openDownloadButton.disabled = !completedDownloadId;
  openPreviewButton.disabled = !completedCaptureId;
  filename.textContent = `文件名称：${result.filename?.split(/[\\/]/).pop() || 'conversation.md'}`;
  status.textContent = result.previewError
    ? `完成结果：已采集 ${result.blockCount} 个去重文本块；浮窗自动打开失败，可点击“浮窗预览采集内容”重试。`
    : `完成结果：已采集 ${result.blockCount} 个去重文本块，已自动打开浮窗预览，可开始下一次采集。`;
}

function fileUrlFromPath(filename) {
  const normalized = filename.replace(/\\/g, '/');
  return `file:///${encodeURI(normalized)}`;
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
  openDownloadButton.disabled = true;
  openPreviewButton.disabled = true;
  filename.textContent = '';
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
  } finally {
    startButton.disabled = false;
  }
});

openDownloadButton.addEventListener('click', async () => {
  if (!completedDownloadId) return;
  openDownloadButton.disabled = true;
  try {
    const [download] = await chrome.downloads.search({ id: completedDownloadId });
    if (!download || download.state !== 'complete') throw new Error('下载尚未完成');
    if (!await chrome.extension.isAllowedFileSchemeAccess()) {
      throw new Error('请在 chrome://extensions 的本扩展详情中启用“允许访问文件网址”');
    }
    const tab = await chrome.tabs.create({ url: fileUrlFromPath(download.filename), active: true });
    logInfo('已在 Chrome 标签页打开下载文件', { downloadId: completedDownloadId, tabId: tab.id, filename: download.filename });
    status.textContent = '已在 Chrome 新标签页打开下载的 Markdown 文件。';
  } catch (error) {
    logError('打开下载文件失败', error);
    status.textContent = `打开失败：${error.message}`;
  } finally {
    openDownloadButton.disabled = false;
  }
});

openPreviewButton.addEventListener('click', async () => {
  if (!completedCaptureId) return;
  openPreviewButton.disabled = true;
  try {
    const url = chrome.runtime.getURL(`viewer.html?capture=${encodeURIComponent(completedCaptureId)}`);
    const previewWindow = await chrome.windows.create({ url, type: 'popup', width: 900, height: 720 });
    logInfo('浮窗预览已打开', { captureId: completedCaptureId, windowId: previewWindow?.id });
    status.textContent = '已打开采集内容浮窗。';
  } catch (error) {
    logError('打开浮窗预览失败', error);
    status.textContent = `浮窗打开失败：${error.message}`;
  } finally {
    openPreviewButton.disabled = false;
  }
});

openLocalMarkdownButton.addEventListener('click', () => {
  localMarkdownFile.value = '';
  localMarkdownFile.click();
});

localMarkdownFile.addEventListener('change', async () => {
  const [file] = localMarkdownFile.files;
  if (!file) return;
  openLocalMarkdownButton.disabled = true;
  try {
    if (!file.name.toLowerCase().endsWith('.md')) throw new Error('请选择 .md 文件');
    const markdown = await file.text();
    const captureId = crypto.randomUUID();
    const title = file.name.replace(/\.md$/i, '') || 'Local Markdown';
    await chrome.storage.local.set({ [`capture:${captureId}`]: { title, markdown } });
    const url = chrome.runtime.getURL(`viewer.html?capture=${encodeURIComponent(captureId)}`);
    const previewWindow = await chrome.windows.create({ url, type: 'popup', width: 900, height: 720 });
    logInfo('本地 Markdown 浮窗已打开', { captureId, filename: file.name, markdownLength: markdown.length, windowId: previewWindow?.id });
    filename.textContent = `文件名称：${file.name}`;
    status.textContent = '完成结果：已在浮窗中打开本地 Markdown。';
  } catch (error) {
    logError('打开本地 Markdown 失败', error);
    status.textContent = `打开失败：${error.message}`;
  } finally {
    openLocalMarkdownButton.disabled = false;
  }
});
