import { describe, expect, it } from 'vitest';
import { splitPageNumber } from './page-number.ts';

describe('splitPageNumber', () => {
  it.each([
    ['Chapter 1 12', 'Chapter 1', 12],
    ['Chapter 1 (12)', 'Chapter 1', 12],
    ['Chapter 1 [12]', 'Chapter 1', 12],
    ['Chapter 1 {12}', 'Chapter 1', 12],
    ['Chapter 1 <12>', 'Chapter 1', 12],
    ['Chapter 1 （12）', 'Chapter 1', 12],
    ['Chapter 1 【12】', 'Chapter 1', 12],
    ['Chapter 1 「12」', 'Chapter 1', 12],
    ['Chapter 1 《12》', 'Chapter 1', 12],
  ])('parses %s', (input, title, page) => {
    expect(splitPageNumber(input)).toEqual({ title, page });
  });

  it('strips trailing separators from the title', () => {
    expect(splitPageNumber('Chapter 1 .... 12')).toEqual({ title: 'Chapter 1', page: 12 });
    expect(splitPageNumber('Chapter 1 --- (12)')).toEqual({ title: 'Chapter 1', page: 12 });
  });

  it('returns a null page when no trailing page number is present', () => {
    expect(splitPageNumber('  Chapter without page  ')).toEqual({
      title: 'Chapter without page',
      page: null,
    });
  });
});
