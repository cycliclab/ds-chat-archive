const captureId = new URLSearchParams(location.search).get('capture');
const key = `capture:${captureId}`;
const content = document.querySelector('#content');
chrome.storage.local.get(key).then((result) => {
  const capture = result[key];
  if (!capture) {
    content.textContent = '找不到采集内容；Markdown 文件已经下载到本地。';
    return;
  }
  document.title = capture.title || 'Captured Markdown';
  content.textContent = capture.markdown;
});
