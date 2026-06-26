import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TocItem } from '../core/types.ts';

type OutlineNode = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];
type RefProxy = Parameters<PDFDocumentProxy['getPageIndex']>[0];

export async function readOutline(doc: PDFDocumentProxy): Promise<TocItem[]> {
  const outline = await doc.getOutline();

  if (outline === null) {
    return [];
  }

  return mapOutlineNodes(doc, outline, []);
}

async function mapOutlineNodes(doc: PDFDocumentProxy, nodes: OutlineNode[], path: number[]): Promise<TocItem[]> {
  const items: TocItem[] = [];

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    const itemPath = [...path, index];
    const pageIndex = await resolvePageIndex(doc, node.dest);
    const children = await mapOutlineNodes(doc, node.items as OutlineNode[], itemPath);

    items.push({
      id: `outline-${itemPath.join('-')}`,
      title: node.title,
      level: itemPath.length,
      pageIndex,
      dest: node.dest,
      source: 'outline',
      children,
    });
  }

  return items;
}

async function resolvePageIndex(doc: PDFDocumentProxy, dest: OutlineNode['dest']): Promise<number | null> {
  const explicitDestination = await resolveDestination(doc, dest);
  const firstDestinationPart = explicitDestination?.[0];

  if (!isRefProxy(firstDestinationPart)) {
    return null;
  }

  try {
    return await doc.getPageIndex(firstDestinationPart);
  } catch {
    return null;
  }
}

async function resolveDestination(
  doc: PDFDocumentProxy,
  dest: OutlineNode['dest'],
): Promise<unknown[] | null> {
  if (typeof dest === 'string') {
    try {
      return await doc.getDestination(dest);
    } catch {
      return null;
    }
  }

  if (Array.isArray(dest)) {
    return dest;
  }

  return null;
}

function isRefProxy(value: unknown): value is RefProxy {
  return (
    typeof value === 'object' &&
    value !== null &&
    'num' in value &&
    'gen' in value &&
    typeof value.num === 'number' &&
    typeof value.gen === 'number'
  );
}
