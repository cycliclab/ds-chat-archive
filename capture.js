/* 当前页面的滚动采集器；复用开源方案中的滚动容器探测、稳定等待和快照合并原则。 */
(function startContentScript() {
  if (globalThis.__scrollCaptureInstalled) return;
  globalThis.__scrollCaptureInstalled = true;

  const Core = globalThis.ScrollCaptureCore;
  const state = { running: false, cancelled: false, overlay: null };

  function logInfo(description, details = {}) {
    console.info({ description: `DS Chat Archive · ${description}`, ...details });
  }

  function logError(description, error, details = {}) {
    console.error({ description: `DS Chat Archive · ${description}`, ...details, error: { name: error.name, message: error.message, stack: error.stack } });
  }

  function delay(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  function isDocumentContainer(container) {
    return container === document.body || container === document.documentElement;
  }

  function getScrollTop(container) {
    return isDocumentContainer(container)
      ? window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0
      : container.scrollTop;
  }

  function getClientHeight(container) {
    return isDocumentContainer(container) ? window.innerHeight : container.clientHeight;
  }

  function getScrollHeight(container) {
    return isDocumentContainer(container)
      ? Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)
      : container.scrollHeight;
  }

  function setScrollTop(container, value) {
    const target = Math.max(0, value);
    if (isDocumentContainer(container)) window.scrollTo(0, target);
    else container.scrollTop = target;
  }

  function messageScore(element) {
    return element.querySelectorAll('[data-message-id], .ds-message, [class*="message"], [class*="markdown"]').length;
  }

  function getScrollContainer() {
    const deepSeekMain = document.querySelector('main');
    let cursor = deepSeekMain;
    while (cursor && cursor !== document.body) {
      const style = getComputedStyle(cursor);
      if (/(auto|scroll|overlay)/.test(style.overflowY) && cursor.scrollHeight > cursor.clientHeight + 80) return cursor;
      cursor = cursor.parentElement;
    }
    const candidates = [...document.querySelectorAll('*')].filter((element) => {
      const style = getComputedStyle(element);
      return /(auto|scroll|overlay)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 80;
    });
    candidates.sort((left, right) => messageScore(right) - messageScore(left) || right.clientHeight * right.clientWidth - left.clientHeight * left.clientWidth);
    return candidates[0] || document.scrollingElement || document.documentElement;
  }

  async function waitForSettle(container, previousTop, timeout = 1800) {
    const startedAt = Date.now();
    let stableTicks = 0;
    let previousHeight = getScrollHeight(container);
    while (Date.now() - startedAt < timeout) {
      await delay(120);
      const currentTop = getScrollTop(container);
      const currentHeight = getScrollHeight(container);
      if (Math.abs(currentTop - previousTop) < 2 && currentHeight === previousHeight) stableTicks += 1;
      else stableTicks = 0;
      previousTop = currentTop;
      previousHeight = currentHeight;
      if (stableTicks >= 3) break;
    }
    await delay(160);
  }

  function roleFor(element) {
    const classes = `${element.className || ''} ${element.closest('[class]')?.className || ''}`.toLowerCase();
    if (element.matches('.fbb737a4') || element.closest('.fbb737a4') || element.dataset.role === 'user' || /user|human/.test(classes)) return 'user';
    if (element.matches('.ds-markdown') || element.closest('.ds-message') || element.dataset.role === 'assistant' || /assistant|bot|deepseek/.test(classes)) return 'assistant';
    return 'content';
  }

  function inlineMarkdown(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    const content = [...node.childNodes].map(inlineMarkdown).join('');
    if (tag === 'br') return '\n';
    if (tag === 'strong' || tag === 'b') return `**${content.trim()}**`;
    if (tag === 'em' || tag === 'i') return `*${content.trim()}*`;
    if (tag === 'del' || tag === 's') return `~~${content.trim()}~~`;
    if (tag === 'code' && node.parentElement?.tagName.toLowerCase() !== 'pre') return `\`${content.trim().replace(/`/g, '\\`')}\``;
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      return href ? `[${content.trim() || href}](${href})` : content;
    }
    if (tag === 'img') return node.alt ? `![${node.alt}](${node.src || ''})` : '';
    return content;
  }

  function tableMarkdown(table) {
    const rows = [...table.querySelectorAll('tr')].map((row) => [...row.querySelectorAll('th, td')].map((cell) => Core.normalizeText(inlineMarkdown(cell)).replace(/\|/g, '\\|')));
    if (!rows.length) return '';
    const width = Math.max(...rows.map((row) => row.length));
    const normalized = rows.map((row) => [...row, ...Array(Math.max(0, width - row.length)).fill('')]);
    const header = normalized[0];
    return [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...normalized.slice(1).map((row) => `| ${row.join(' | ')} |`)].join('\n');
  }

  function elementMarkdown(element, depth = 0) {
    if (element.nodeType === Node.TEXT_NODE) return element.nodeValue;
    if (element.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = element.tagName.toLowerCase();
    if (['script', 'style', 'button', 'svg', 'noscript'].includes(tag)) return '';
    if (tag === 'pre') {
      const code = element.querySelector('code') || element;
      const language = [...code.classList].find((item) => item.startsWith('language-'))?.replace('language-', '') || '';
      return `\n\n\`\`\`${language}\n${code.textContent.trim()}\n\`\`\`\n\n`;
    }
    if (tag === 'table') return `\n\n${tableMarkdown(element)}\n\n`;
    if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${inlineMarkdown(element).trim()}\n\n`;
    if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article') return `\n\n${[...element.childNodes].map((node) => elementMarkdown(node, depth)).join('')}\n\n`;
    if (tag === 'blockquote') return `\n\n${Core.normalizeText(inlineMarkdown(element)).split('\n').map((line) => `> ${line}`).join('\n')}\n\n`;
    if (tag === 'hr') return '\n\n---\n\n';
    if (tag === 'ul' || tag === 'ol') {
      return `\n${[...element.children].filter((child) => child.tagName.toLowerCase() === 'li').map((item, index) => {
        const prefix = tag === 'ol' ? `${index + 1}.` : '-';
        return `${'  '.repeat(depth)}${prefix} ${Core.normalizeText([...item.childNodes].map((node) => node.tagName?.toLowerCase() === 'ul' || node.tagName?.toLowerCase() === 'ol' ? elementMarkdown(node, depth + 1) : inlineMarkdown(node)).join(''))}`;
      }).join('\n')}\n`;
    }
    return inlineMarkdown(element);
  }

  function extractVisibleBlocks(includeThought) {
    const deepSeekSelectors = '.fbb737a4, .ds-message .ds-markdown:not(.ds-think-content .ds-markdown)';
    let elements = [...document.querySelectorAll(deepSeekSelectors)];
    if (!elements.length) {
      const selectors = 'article, [data-message-id], [data-testid*="message"], .ds-message';
      elements = [...document.querySelectorAll(selectors)];
    }
    if (!elements.length) {
      const main = document.querySelector('main') || document.body;
      elements = [...main.children].filter((element) => element.textContent.trim());
    }
    return elements.map((element) => ({ element, role: roleFor(element) }))
      .filter(({ role }) => role === 'user' || role === 'assistant')
      .sort((left, right) => {
        const position = left.element.compareDocumentPosition(right.element);
        if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        return 0;
      })
      .map(({ element, role }) => {
        const clone = element.cloneNode(true);
        clone.querySelectorAll('button, svg, .copy-button').forEach((node) => node.remove());
        const thought = role === 'assistant' ? element.closest('.ds-message')?.querySelector('.ds-think-content') : null;
        const thoughtMarkdown = thought ? Core.normalizeText(elementMarkdown(thought)) : '';
        const content = Core.normalizeText(elementMarkdown(clone));
        return {
          role,
          markdown: role === 'assistant'
            ? Core.combineAssistantMarkdown(content, thoughtMarkdown, includeThought)
            : content
        };
      }).filter((block) => block.markdown.length > 0);
  }

  function conversationTitle() {
    const candidates = [
      { selector: '.f8d1e4c0 .afa34042', source: 'deepseek-sidebar-title' },
      { selector: '.f8d1e4c0', source: 'deepseek-sidebar-container' },
      { selector: '.ds-title', source: 'deepseek-title' },
      { selector: 'main h1', source: 'main-heading' },
      { selector: 'h1', source: 'heading' }
    ];
    for (const candidate of candidates) {
      const element = document.querySelector(candidate.selector);
      const title = Core.normalizeText(element?.textContent);
      if (!element?.closest('button, [role="button"], a') && Core.isConversationTitle(title)) {
        return { title, source: candidate.source };
      }
    }
    const metadataTitle = Core.normalizeText(document.querySelector('meta[property="og:title"]')?.content);
    if (Core.isConversationTitle(metadataTitle)) return { title: metadataTitle, source: 'open-graph-title' };
    const pageTitle = Core.normalizeText(document.title);
    if (Core.isConversationTitle(pageTitle)) return { title: pageTitle, source: 'document-title' };
    return { title: '未命名会话', source: 'fallback' };
  }

  function showOverlay(text) {
    if (!state.overlay) {
      state.overlay = document.createElement('div');
      state.overlay.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:320px;padding:12px 14px;border-radius:10px;background:#111827;color:#fff;font:13px/1.4 system-ui;box-shadow:0 8px 28px #0008';
      document.documentElement.append(state.overlay);
    }
    state.overlay.textContent = text;
  }

  function removeOverlay() {
    state.overlay?.remove();
    state.overlay = null;
  }

  async function capture(direction, includeThought) {
    if (state.running) throw new Error('采集正在进行');
    state.running = true;
    state.cancelled = false;
    const container = getScrollContainer();
    const stepDirection = direction === 'up' ? -1 : 1;
    const blocks = [];
    let known = new Set();
    const conversation = conversationTitle();
    const title = conversation.title;
    logInfo('采集输入', { direction, includeThought, url: location.href, title, titleSource: conversation.source });
    const collect = () => {
      const result = Core.appendUniqueBlocks(known, extractVisibleBlocks(includeThought));
      known = result.known;
      if (stepDirection < 0) blocks.unshift(...result.added);
      else blocks.push(...result.added);
      return result.added.length;
    };

    try {
      const edge = stepDirection < 0 ? Math.max(0, getScrollHeight(container) - getClientHeight(container)) : 0;
      setScrollTop(container, edge);
      await waitForSettle(container, edge);
      const initialAdded = collect();
      let passes = 0;
      while (!state.cancelled && passes < 400) {
        const previous = getScrollTop(container);
        const target = previous + stepDirection * getClientHeight(container);
        setScrollTop(container, target);
        await waitForSettle(container, previous);
        const current = getScrollTop(container);
        const added = collect();
        passes += 1;
        showOverlay(`正在采集：第 ${passes} 段，新增 ${added} 块，共 ${blocks.length} 块`);
        const atEdge = stepDirection < 0 ? current <= 1 : current + getClientHeight(container) >= getScrollHeight(container) - 1;
        if (atEdge || Math.abs(current - previous) < 2) break;
      }
      if (state.cancelled) throw new Error('采集已取消');
      const markdown = Core.buildMarkdown({ title, url: location.href, capturedAt: new Date().toISOString(), blocks });
      const filename = Core.filenameFromTitle(title);
      logInfo('采集汇总输出', { initialAdded, passes, blockCount: blocks.length, markdownLength: markdown.length, filename });
      logInfo('captureComplete 消息发送', { title, filename, blockCount: blocks.length, markdownLength: markdown.length });
      const exportResult = await chrome.runtime.sendMessage({ type: 'captureComplete', title, filename, markdown, blockCount: blocks.length });
      if (!exportResult?.ok) throw new Error(exportResult?.error || '导出未完成');
      logInfo('导出完成确认', exportResult);
      showOverlay(exportResult.previewError
        ? `采集完成：${blocks.length} 块。文件已下载，但浮窗打开失败。`
        : `采集完成：${blocks.length} 块。文件已下载，已自动打开浮窗预览。`);
      await delay(2600);
      removeOverlay();
      return { blockCount: blocks.length, captureId: exportResult.captureId, downloadId: exportResult.downloadId, filename: exportResult.filename };
    } catch (error) {
      logError('采集失败', error, { blockCount: blocks.length });
      showOverlay(`采集失败：${error.message}`);
      throw error;
    } finally {
      state.running = false;
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message.type === 'startCapture') {
      capture(message.direction, message.includeThought !== false).then(respond).catch((error) => respond({ error: error.message }));
      return true;
    }
    if (message.type === 'cancelCapture') {
      state.cancelled = true;
      respond({ cancelled: true });
    }
  });
})();
