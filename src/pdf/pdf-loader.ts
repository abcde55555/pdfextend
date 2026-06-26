import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageText, TextSpan } from '../core/types.ts';

type PdfTextItem = {
  str: string;
  transform: unknown[];
  height: number;
  fontName: string;
  width: number;
};

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export class PdfPasswordError extends Error {
  readonly reason: number;

  constructor(reason: number) {
    super(reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD ? 'Incorrect PDF password.' : 'PDF password required.');
    this.name = 'PdfPasswordError';
    this.reason = reason;
  }
}

export async function loadPdf(url: string): Promise<PDFDocumentProxy> {
  const loadingTask = pdfjsLib.getDocument({ url });
  loadingTask.onPassword = (_updatePassword: (password: string) => void, reason: number) => {
    throw new PdfPasswordError(reason);
  };

  return loadingTask.promise.catch((error: unknown) => {
    if (isPdfPasswordException(error)) {
      throw new PdfPasswordError(error.code);
    }

    throw error;
  });
}

export async function extractPageText(doc: PDFDocumentProxy, pageIndex: number): Promise<PageText> {
  const page = await doc.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();
  const spans: TextSpan[] = [];

  for (const item of textContent.items) {
    if (isTextItem(item)) {
      spans.push(toTextSpan(item));
    }
  }

  return {
    pageIndex,
    width: viewport.width,
    height: viewport.height,
    spans,
  };
}

export async function extractAllText(doc: PDFDocumentProxy): Promise<PageText[]> {
  const pages: PageText[] = [];

  for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex += 1) {
    pages.push(await extractPageText(doc, pageIndex));
  }

  return pages;
}

function toTextSpan(item: PdfTextItem): TextSpan {
  const x = typeof item.transform[4] === 'number' ? item.transform[4] : 0;
  const y = typeof item.transform[5] === 'number' ? item.transform[5] : 0;

  return {
    str: item.str,
    fontSize: item.height,
    fontName: item.fontName,
    x,
    y,
    width: item.width,
  };
}

function isTextItem(item: unknown): item is PdfTextItem {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    'transform' in item &&
    'height' in item &&
    'fontName' in item &&
    'width' in item &&
    typeof item.str === 'string' &&
    Array.isArray(item.transform) &&
    typeof item.height === 'number' &&
    typeof item.fontName === 'string' &&
    typeof item.width === 'number'
  );
}

function isPdfPasswordException(error: unknown): error is { code: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'number' &&
    (error.code === pdfjsLib.PasswordResponses.NEED_PASSWORD ||
      error.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD)
  );
}
