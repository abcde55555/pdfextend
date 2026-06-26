/**
 * Client API for the TOC detection worker.
 * Usage: import { runDetectionInWorker } from './worker-client.ts'
 */

import type { PageText, TocItem } from './types.ts';
import TocWorker from './toc.worker.ts?worker';

export async function runDetectionInWorker(
  pages: PageText[],
): Promise<TocItem[]> {
  return new Promise((resolve, reject) => {
    const worker = new TocWorker();

    worker.onmessage = (event): void => {
      if (event.data.type === 'result') {
        worker.terminate();
        resolve(event.data.toc);
      } else if (event.data.type === 'error') {
        worker.terminate();
        reject(new Error(event.data.message));
      }
    };

    worker.onerror = (error): void => {
      worker.terminate();
      reject(new Error(error.message));
    };

    worker.postMessage({ type: 'detect', pages });
  });
}
