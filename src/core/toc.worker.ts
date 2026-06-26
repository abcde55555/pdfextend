/**
 * Web Worker for TOC detection.
 * Executes the CPU-heavy heuristic detection off the main thread.
 */

import { detectToc } from './toc-detector.ts';
import type { PageText, TocItem } from './types.ts';

export type WorkerInput = {
  type: 'detect';
  pages: PageText[];
};

export type WorkerOutput =
  | { type: 'result'; toc: TocItem[] }
  | { type: 'error'; message: string };

const ctx = self as unknown as Worker;

ctx.onmessage = async (event: MessageEvent<WorkerInput>): Promise<void> => {
  try {
    switch (event.data.type) {
      case 'detect': {
        const toc = detectToc(event.data.pages);
        ctx.postMessage({ type: 'result', toc } satisfies WorkerOutput);
        break;
      }
    }
  } catch (error) {
    ctx.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    } satisfies WorkerOutput);
  }
};
