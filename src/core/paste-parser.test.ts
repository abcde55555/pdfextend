import { describe, expect, it } from 'vitest';
import { parsePastedToc } from './paste-parser.ts';

describe('parsePastedToc', () => {
  it('returns an empty tree for empty input', () => {
    expect(parsePastedToc(' \n\t\n')).toEqual([]);
  });

  it('applies the page-offset convention from CONTRACTS', () => {
    const toc = parsePastedToc('Chapter One 1', { offset: 14 });

    expect(toc).toHaveLength(1);
    expect(toc[0]).toMatchObject({
      id: 't-0',
      title: 'Chapter One',
      level: 1,
      pageIndex: 14,
      source: 'pasted',
    });
  });

  it('builds indentation levels from leading whitespace', () => {
    const toc = parsePastedToc([
      'Part One 1',
      '  Chapter One 2',
      '    Section One 3',
      '  Chapter Two 4',
      'Part Two 5',
    ].join('\n'));

    expect(toc).toHaveLength(2);
    expect(toc[0].title).toBe('Part One');
    expect(toc[0].children).toHaveLength(2);
    expect(toc[0].children[0]).toMatchObject({ title: 'Chapter One', level: 2, pageIndex: 1 });
    expect(toc[0].children[0].children[0]).toMatchObject({ title: 'Section One', level: 3, pageIndex: 2 });
    expect(toc[0].children[1]).toMatchObject({ title: 'Chapter Two', level: 2, pageIndex: 3 });
    expect(toc[1]).toMatchObject({ title: 'Part Two', level: 1, pageIndex: 4 });
  });

  it('uses regex level patterns before indentation', () => {
    const toc = parsePastedToc([
      '第1章 Getting Started 1',
      '1.1 Install 2',
      '1.1.1 Requirements 3',
      '第2章 Usage 4',
    ].join('\n'), {
      levelPatterns: ['^第\\d+章', '^\\d+\\.\\d+\\s', '^\\d+\\.\\d+\\.\\d+\\s'],
    });

    expect(toc).toHaveLength(2);
    expect(toc[0]).toMatchObject({ title: '第1章 Getting Started', level: 1, pageIndex: 0 });
    expect(toc[0].children[0]).toMatchObject({ title: '1.1 Install', level: 2, pageIndex: 1 });
    expect(toc[0].children[0].children[0]).toMatchObject({ title: '1.1.1 Requirements', level: 3, pageIndex: 2 });
    expect(toc[1]).toMatchObject({ title: '第2章 Usage', level: 1, pageIndex: 3 });
  });

  it('keeps null pageIndex when a line has no page number', () => {
    const toc = parsePastedToc('Appendix without page');

    expect(toc[0]).toMatchObject({ title: 'Appendix without page', pageIndex: null });
  });
});
