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

  return { createMarkdownRenderer };
});
