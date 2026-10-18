/* 全部纯函数可在浏览器与 Node 测试中复用。 */
(function attachCore(global) {
  function normalizeText(value) {
    return String(value || '')
      .replace(/\u200B|\uFEFF/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function hashText(value) {
    let hash = 2166136261;
    // 去重只关心可见语义；浏览器重排造成的换行差异不应产生重复块。
    const input = normalizeText(value).replace(/\s+/g, ' ');
    for (let index = 0; index < input.length; index += 1) {
      hash ^= input.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `${input.length}:${(hash >>> 0).toString(16)}`;
  }

  function appendUniqueBlocks(existing, incoming) {
    const known = existing instanceof Set ? existing : new Set(existing || []);
    const added = [];
    for (const block of incoming) {
      const markdown = normalizeText(block.markdown);
      if (!markdown) continue;
      const signature = normalizeText(`${block.role || 'content'}\n${markdown}`).replace(/\s+/g, ' ');
      // Set 保存完整语义签名，避免哈希碰撞导致不同消息被误删。
      if (known.has(signature)) continue;
      known.add(signature);
      added.push({ ...block, markdown, key: hashText(signature) });
    }
    return { known, added };
  }

  function filenameFromTitle(title) {
    const safe = normalizeText(title || 'page-capture')
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .slice(0, 96) || 'page-capture';
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    return `${safe}-${timestamp}.md`;
  }

  function isConversationTitle(value) {
    const title = normalizeText(value);
    const controls = new Set(['下载', '分享', '删除', '编辑', '复制', '搜索', '设置', '新建会话', 'deepseek', 'deepseek chat', 'download', 'share', 'delete', 'edit', 'copy', 'search', 'settings', 'new chat']);
    return title.length >= 2 && title.length <= 120 && !controls.has(title.toLowerCase());
  }

  function buildMarkdown({ title, url, capturedAt, blocks }) {
    const heading = normalizeText(title || 'Page capture').replace(/^#+\s*/, '') || 'Page capture';
    const metadata = [
      `- Source: ${url || ''}`,
      `- Captured: ${capturedAt || new Date().toISOString()}`,
      `- Blocks: ${blocks.length}`
    ].join('\n');
    const content = blocks.map((block) => {
      const marker = block.role === 'user' ? 'USER_PROMPT' : 'DEEPSEEK_RESPONSE';
      return `[${marker}]\n\n${normalizeText(block.markdown)}\n\n[/${marker}]`;
    }).join('\n\n---\n\n');
    return normalizeText(`# ${heading}\n\n${metadata}\n\n---\n\n${content}`) + '\n';
  }

  function combineAssistantMarkdown(content, thought, includeThought) {
    const response = normalizeText(content);
    const reasoning = normalizeText(thought);
    if (!includeThought || !reasoning) return response;
    return normalizeText(`[DEEPSEEK_REASONING]\n\n${reasoning}\n\n[/DEEPSEEK_REASONING]\n\n[DEEPSEEK_ANSWER]\n\n${response}\n\n[/DEEPSEEK_ANSWER]`);
  }

  const api = { normalizeText, hashText, appendUniqueBlocks, filenameFromTitle, isConversationTitle, buildMarkdown, combineAssistantMarkdown };
  global.ScrollCaptureCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
