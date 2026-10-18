const captureId = new URLSearchParams(location.search).get('capture');
const key = `capture:${captureId}`;
const content = document.querySelector('#content');

function showError(message, error) {
  content.classList.add('viewer-error');
  content.textContent = message;
  console.error({
    description: '[DS Chat Archive] preview failed',
    message: error?.message || String(error || message),
    stack: error?.stack
  });
}

function prepareLinks() {
  for (const link of content.querySelectorAll('a[href]')) {
    const url = new URL(link.getAttribute('href'), location.href);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
}

async function loadCapture() {
  if (!captureId) {
    showError('缺少采集记录标识，无法加载 Markdown 预览。');
    return;
  }

  try {
    const result = await chrome.storage.local.get(key);
    const capture = result[key];
    if (!capture?.markdown) {
      showError('找不到采集内容；Markdown 文件已经下载到本地。');
      return;
    }

    const renderMarkdown = DSChatArchiveViewer.createMarkdownRenderer({
      Marked: globalThis.marked.Marked,
      markedHighlight: globalThis.markedHighlight.markedHighlight,
      hljs: globalThis.hljs,
      sanitize: (html) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })
    });

    document.title = capture.title || 'DeepSeek Chat Archive';
    content.innerHTML = renderMarkdown(capture.markdown);
    const collapsibleBlockCount = DSChatArchiveViewer.prepareCollapsibleBlocks(content);
    prepareLinks();
    console.info({
      description: '[DS Chat Archive] preview rendered',
      captureId,
      title: capture.title,
      markdownLength: capture.markdown.length,
      collapsibleBlockCount
    });
  } catch (error) {
    showError('Markdown 预览加载失败，请打开扩展控制台查看错误。', error);
  }
}

loadCapture();
