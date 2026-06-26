import type { FlatTocEntry, PasteParseOptions, TocItem } from './types.ts';
import { splitPageNumber } from './page-number.ts';
import { buildTree } from './toc-detector.ts';

interface ParsedLine {
  raw: string;
  content: string;
  indent: number;
}

function countLeadingWhitespace(line: string): number {
  let count = 0;
  for (const char of line) {
    if (char === ' ') {
      count += 1;
    } else if (char === '\t') {
      count += 4;
    } else {
      break;
    }
  }
  return count;
}

function regexLevel(content: string, patterns: readonly (string | null)[]): number | null {
  for (let index = 0; index < patterns.length; index += 1) {
    const pattern = patterns[index];
    if (pattern === null) {
      continue;
    }

    if (new RegExp(pattern, 'u').test(content)) {
      return index + 1;
    }
  }

  return null;
}

function indentationLevel(indent: number, knownIndents: number[]): number {
  let index = knownIndents.indexOf(indent);
  if (index === -1) {
    knownIndents.push(indent);
    knownIndents.sort((left, right) => left - right);
    index = knownIndents.indexOf(indent);
  }

  return index + 1;
}

export function parsePastedToc(text: string, opts?: PasteParseOptions): TocItem[] {
  const offset = opts?.offset ?? 0;
  const parsedLines: ParsedLine[] = text
    .split(/\r?\n/u)
    .map((raw) => ({ raw, content: raw.trim(), indent: countLeadingWhitespace(raw) }))
    .filter((line) => line.content.length > 0);

  const knownIndents: number[] = [];
  const flat: FlatTocEntry[] = parsedLines.map((line) => {
    const split = splitPageNumber(line.content);
    const level = opts?.levelPatterns === undefined
      ? indentationLevel(line.indent, knownIndents)
      : regexLevel(split.title, opts.levelPatterns) ?? indentationLevel(line.indent, knownIndents);

    return {
      title: split.title,
      level,
      page: split.page === null ? null : split.page + offset - 1,
      source: 'pasted',
    };
  });

  return buildTree(flat);
}
