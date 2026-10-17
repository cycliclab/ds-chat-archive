const startButton = document.querySelector('#start');
const direction = document.querySelector('#direction');
const includeThought = document.querySelector('#include-thought');
const status = document.querySelector('#status');

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    status.textContent = '正在滚动和采集，请不要切换页面…';
    const result = await chrome.runtime.sendMessage({ type: 'startCapture', tabId: tab?.id, direction: direction.value, includeThought: includeThought.checked });
    if (result?.error) throw new Error(result.error);
    status.textContent = `已完成：${result.blockCount} 个去重文本块。`;
  } catch (error) {
    status.textContent = `失败：${error.message}`;
    startButton.disabled = false;
  }
});
