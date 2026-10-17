const startButton = document.querySelector('#start');
const direction = document.querySelector('#direction');
const includeThought = document.querySelector('#include-thought');
const status = document.querySelector('#status');

async function showSavedStatus() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const result = await chrome.runtime.sendMessage({ type: 'getStatus', tabId: tab.id });
  if (result?.state === 'complete') status.textContent = `已完成：${result.blockCount} 个去重文本块，预览已打开。`;
  if (result?.state === 'error') status.textContent = `失败：${result.message}`;
}

showSavedStatus().catch((error) => console.error('[DS Chat Archive] popup status failed', error));

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    console.info('[DS Chat Archive] popup start input', { tabId: tab?.id, direction: direction.value, includeThought: includeThought.checked });
    status.textContent = '正在滚动和采集，请不要切换页面…';
    const result = await chrome.runtime.sendMessage({ type: 'startCapture', tabId: tab?.id, direction: direction.value, includeThought: includeThought.checked });
    if (result?.error) throw new Error(result.error);
    console.info('[DS Chat Archive] popup start output', result);
    status.textContent = `已完成：${result.blockCount} 个去重文本块。`;
  } catch (error) {
    status.textContent = `失败：${error.message}`;
    startButton.disabled = false;
  }
});
