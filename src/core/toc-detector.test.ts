import { describe, expect, it } from 'vitest';
import { buildTree, detectToc } from './toc-detector.ts';
import type { FlatTocEntry, PageText, TextSpan } from './types.ts';

function span(str: string, fontSize: number, y: number, fontName = 'Regular'): TextSpan {
  return { str, fontSize, fontName, x: 72, y, width: str.length * fontSize * 0.5 };
}

function page(pageIndex: number, spans: TextSpan[]): PageText {
  return { pageIndex, width: 600, height: 800, spans };
}

describe('buildTree', () => {
  it('builds a nested tree from a flat level list', () => {
    const flat: FlatTocEntry[] = [
      { title: 'A', level: 1, page: 0, source: 'heuristic' },
      { title: 'A.1', level: 2, page: 1, source: 'heuristic', y: 500 },
      { title: 'A.1.a', level: 3, page: 2, source: 'heuristic' },
      { title: 'B', level: 1, page: 3, source: 'heuristic' },
    ];

    const tree = buildTree(flat);

    expect(tree).toHaveLength(2);
    expect(tree[0]).toMatchObject({ id: 't-0', title: 'A', level: 1, pageIndex: 0 });
    expect(tree[0].children[0]).toMatchObject({ id: 't-1', title: 'A.1', level: 2, pageIndex: 1, y: 500 });
    expect(tree[0].children[0].children[0]).toMatchObject({ id: 't-2', title: 'A.1.a', level: 3, pageIndex: 2 });
    expect(tree[1]).toMatchObject({ id: 't-3', title: 'B', level: 1, pageIndex: 3 });
  });
});

describe('detectToc', () => {
  it('returns an empty tree for empty input', () => {
    expect(detectToc([])).toEqual([]);
  });

  it('detects headings on a single page', () => {
    const toc = detectToc([
      page(0, [
        span('Document Title', 24, 740, 'Helvetica-Bold'),
        span('This is ordinary body text.', 10, 700),
        span('More ordinary body text.', 10, 680),
      ]),
    ]);

    expect(toc).toHaveLength(1);
    expect(toc[0]).toMatchObject({
      title: 'Document Title',
      level: 1,
      pageIndex: 0,
      y: 740,
      source: 'heuristic',
    });
  });

  it('filters repeating header and footer text across many pages', () => {
    const pages = [0, 1, 2, 3].map((index) => page(index, [
      span('Book Header', 16, 780, 'Helvetica-Bold'),
      span('Footer', 16, 20, 'Helvetica-Bold'),
      span(`Chapter ${index + 1}`, 18, 700, 'Helvetica-Bold'),
      span('Body text line one.', 10, 650),
      span('Body text line two.', 10, 630),
    ]));

    const toc = detectToc(pages);

    expect(toc.map((item) => item.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4']);
    expect(toc.every((item) => item.title !== 'Book Header' && item.title !== 'Footer')).toBe(true);
  });

  it('filters out page numbers in header/footer zone', () => {
    const pages = [0, 1, 2].map((index) => page(index, [
      span(`Chapter ${index + 1}`, 18, 700, 'Helvetica-Bold'),
      span('1.1 Requirements', 12, 650, 'Helvetica-Bold'),
      // 底部页码（y=30，在页面高度800的底部8%=64范围内）
      span(String(index + 1), 10, 30, 'Helvetica-Bold'),
      // 顶部页码（y=780，在顶部范围内）
      span(`Page ${index + 1}`, 10, 780, 'Helvetica-Bold'),
    ]));

    const toc = detectToc(pages);

    // 页码不应被识别为标题
    expect(toc.some((item) => item.title === '1' || item.title === '2' || item.title === '3')).toBe(false);
    expect(toc.some((item) => item.title.includes('Page'))).toBe(false);
    // 真正的标题应该保留
    expect(toc.some((item) => item.title.includes('Chapter'))).toBe(true);
  });

  it('maps font sizes and numbering depth to nested heading levels', () => {
    const toc = detectToc([
      page(0, [
        span('1 Introduction', 20, 740, 'Helvetica-Bold'),
        span('1.1 Background', 18, 700, 'Helvetica-Bold'),
        span('1.1.1 Prior Art', 18, 660, 'Helvetica-Bold'),
        span('Body text line one.', 10, 620),
        span('Body text line two.', 10, 600),
      ]),
    ]);

    expect(toc).toHaveLength(1);
    expect(toc[0]).toMatchObject({ title: '1 Introduction', level: 1, pageIndex: 0 });
    expect(toc[0].children[0]).toMatchObject({ title: '1.1 Background', level: 2, pageIndex: 0 });
    expect(toc[0].children[0].children[0]).toMatchObject({ title: '1.1.1 Prior Art', level: 3, pageIndex: 0 });
  });
});
