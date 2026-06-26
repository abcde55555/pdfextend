const viewerPath = 'src/viewer/viewer.html';
const viewerUrl = chrome.runtime.getURL(viewerPath);
const extensionOrigin = new URL(viewerUrl).origin;

function isPdfNavigationUrl(url: string): boolean {
  if (url.startsWith(extensionOrigin)) {
    return false;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return false;
  }

  if (!['http:', 'https:', 'file:'].includes(parsedUrl.protocol)) {
    return false;
  }

  return parsedUrl.pathname.toLowerCase().endsWith('.pdf');
}

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0 || !isPdfNavigationUrl(details.url)) {
    return;
  }

  const redirectUrl = `${viewerUrl}?file=${encodeURIComponent(details.url)}`;
  void chrome.tabs.update(details.tabId, { url: redirectUrl });
});
