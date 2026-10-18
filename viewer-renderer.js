(function attachViewerRenderer(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.DSChatArchiveViewer = api;
  }
})(globalThis, function createViewerRendererApi() {
  function createMarkdownRenderer({ Marked, markedHighlight, hljs, sanitize }) {
    if (!Marked || !markedHighlight || !hljs || !sanitize) {
      throw new Error('Markdown renderer dependencies are unavailable');
    }

    const parser = new Marked(
      markedHighlight({
        emptyLangClass: 'hljs',
        langPrefix: 'hljs language-',
        highlight(code, language) {
          const selectedLanguage = hljs.getLanguage(language) ? language : 'plaintext';
          return hljs.highlight(code, { language: selectedLanguage }).value;
        }
      })
    );

    return function renderMarkdown(markdown) {
      return sanitize(parser.parse(String(markdown || '')));
    };
  }

  function prepareCollapsibleBlocks(container) {
    const markerPattern = /^\[(\/)?(USER_PROMPT|DEEPSEEK_RESPONSE|DEEPSEEK_REASONING|DEEPSEEK_ANSWER)\]$/;
    const labels = {
      USER_PROMPT: '用户提问',
      DEEPSEEK_RESPONSE: 'LLM 回复',
      DEEPSEEK_REASONING: 'LLM 思考链',
      DEEPSEEK_ANSWER: 'LLM 最终答案'
    };
    const document = container.ownerDocument;
    const root = document.createDocumentFragment();
    const stack = [{ marker: null, body: root, round: 0 }];
    let blockCount = 0;
    let round = 0;

    for (const element of [...container.children]) {
      const match = element.tagName === 'P' ? element.textContent.trim().match(markerPattern) : null;
      if (!match) {
        stack.at(-1).body.append(element);
        continue;
      }

      const [, closing, marker] = match;
      if (closing) {
        if (stack.length > 1 && stack.at(-1).marker === marker) {
          stack.pop();
          element.remove();
        } else {
          stack.at(-1).body.append(element);
        }
        continue;
      }

      const details = document.createElement('details');
      if (marker === 'USER_PROMPT') round += 1;
      if (marker === 'DEEPSEEK_RESPONSE' && round === 0) round = 1;
      const blockRound = marker === 'DEEPSEEK_REASONING' || marker === 'DEEPSEEK_ANSWER'
        ? stack.at(-1).round || round || 1
        : round || 1;
      details.className = 'conversation-block';
      details.dataset.marker = marker.toLowerCase();
      details.dataset.round = String(blockRound);
      details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = `第 ${blockRound} 轮 · ${labels[marker]}`;
      const body = document.createElement('div');
      body.className = 'conversation-block-body';
      details.append(summary, body);
      stack.at(-1).body.append(details);
      stack.push({ marker, body, round: blockRound });
      element.remove();
      blockCount += 1;
    }

    container.replaceChildren(root);
    return blockCount;
  }

  return { createMarkdownRenderer, prepareCollapsibleBlocks };
});
