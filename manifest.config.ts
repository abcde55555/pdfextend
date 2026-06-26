import { defineManifest } from '@crxjs/vite-plugin';

// MV3 manifest. The extension takes over PDF rendering: the service worker
// intercepts navigations to *.pdf and redirects them to viewer.html.
export default defineManifest({
  manifest_version: 3,
  name: 'PDFExtend',
  version: '0.0.1',
  description: 'Takes over PDF rendering and auto-generates a table-of-contents outline.',
  minimum_chrome_version: '116',
  icons: {
    '128': 'icons/icon128.png',
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  permissions: ['webNavigation', 'storage', 'declarativeNetRequestWithHostAccess'],
  host_permissions: ['<all_urls>'],
  // viewer.html is the self-built reader. Exposed as a web-accessible resource
  // so the service worker can redirect PDF navigations to it.
  web_accessible_resources: [
    {
      resources: ['src/viewer/viewer.html', 'assets/*'],
      matches: ['<all_urls>'],
    },
  ],
});
