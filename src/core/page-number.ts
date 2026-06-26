import type { SplitLine } from './types.ts';

const PAGE_NUMBER_PATTERNS: readonly RegExp[] = [
  /^(?<title>.*?)[ .-]*\((?<page>\d+)\)\s*$/u,
  /^(?<title>.*?)[ .-]*\[(?<page>\d+)\]\s*$/u,
  /^(?<title>.*?)[ .-]*\{(?<page>\d+)\}\s*$/u,
  /^(?<title>.*?)[ .-]*<(?<page>\d+)>\s*$/u,
  /^(?<title>.*?)[ .-]*（(?<page>\d+)）\s*$/u,
  /^(?<title>.*?)[ .-]*【(?<page>\d+)】\s*$/u,
  /^(?<title>.*?)[ .-]*「(?<page>\d+)」\s*$/u,
  /^(?<title>.*?)[ .-]*《(?<page>\d+)》\s*$/u,
  /^(?<title>.*?)[ .-]+(?<page>\d+)\s*$/u,
  /^(?<title>.*?)(?<page>\d+)\s*$/u,
];

function cleanTitle(title: string): string {
  return title.trim().replace(/[ .-]+$/u, '').trim();
}

export function splitPageNumber(text: string): SplitLine {
  const trimmed = text.trim();

  for (const pattern of PAGE_NUMBER_PATTERNS) {
    const match = pattern.exec(trimmed);
    const groups = match?.groups;
    if (groups === undefined) {
      continue;
    }

    return {
      title: cleanTitle(groups.title ?? ''),
      page: Number.parseInt(groups.page ?? '', 10),
    };
  }

  return { title: trimmed, page: null };
}
