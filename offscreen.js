const activeBlobUrls = new Set();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'offscreen') return;
  if (message.type === 'createDownloadBlobUrl') {
    const downloadUrl = URL.createObjectURL(new Blob([message.markdown], { type: 'text/markdown;charset=utf-8' }));
    activeBlobUrls.add(downloadUrl);
    respond({ downloadUrl });
  }
  if (message.type === 'revokeDownloadBlobUrl') {
    if (activeBlobUrls.delete(message.downloadUrl)) URL.revokeObjectURL(message.downloadUrl);
    respond({ ok: true });
  }
});
