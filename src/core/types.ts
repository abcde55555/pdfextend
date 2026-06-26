/**
 * Shared domain types for PDFExtend. This file is the CONTRACT every layer
 * builds against — keep it DOM-free and pdf.js-free so `core/` stays unit-testable.
 *
 * Do not import anything from pdfjs-dist here. The integration layer adapts
 * pdf.js objects into these plain shapes.
 */

/** Where a TOC entry came from. Priority when merging: outline > heuristic > pasted > manual edits win on conflict. */
export type TocSource = 'outline' | 'heuristic' | 'pasted' | 'manual';

/** A single table-of-contents entry, forming a tree via `children`. */
export interface TocItem {
  /** Stable unique id (e.g. crypto.randomUUID or deterministic path id). */
  id: string;
  /** Display text of the entry. */
  title: string;
  /** 1-based heading level. Top-level entries are level 1. */
  level: number;
  /**
   * 0-based PDF physical page index the entry points to, AFTER applying the
   * user page offset. May be null when the source provides no resolvable page
   * (e.g. pasted text with no page number) — UI should surface this.
   */
  pageIndex: number | null;
  /** Optional in-page vertical position (PDF user-space units from top) for precise scroll. */
  y?: number;
  /** Opaque pdf.js destination, preserved for precise navigation when available. */
  dest?: unknown;
  /** Origin of this entry. */
  source: TocSource;
  /** Child entries (deeper levels). */
  children: TocItem[];
}

/** A flat heading candidate produced before tree-building. Internal to detection. */
export interface FlatTocEntry {
  title: string;
  level: number;
  /** Page number as understood by the source (PRINTED page for pasted text; 0-based physical for heuristic). */
  page: number | null;
  source: TocSource;
  y?: number;
  dest?: unknown;
}

/**
 * One run of text extracted from a PDF page, with the layout signals the
 * heuristic detector needs. Adapted from pdf.js getTextContent items by the
 * integration layer; `core/` only ever sees this plain shape.
 */
export interface TextSpan {
  /** The text string of this run. */
  str: string;
  /** Font height in PDF user-space units (primary size signal). */
  fontSize: number;
  /** Font family/name as reported by pdf.js (used to sniff Bold/Black/Heavy). */
  fontName: string;
  /** Left edge x in PDF user-space units. */
  x: number;
  /** Baseline y in PDF user-space units (origin bottom-left, pdf.js convention). */
  y: number;
  /** Run width in PDF user-space units. */
  width: number;
}

/** All text spans of a single page plus its dimensions. */
export interface PageText {
  /** 0-based physical page index. */
  pageIndex: number;
  /** Page width in PDF user-space units. */
  width: number;
  /** Page height in PDF user-space units. */
  height: number;
  spans: TextSpan[];
}

/** Tunable knobs for heuristic TOC detection. All optional; detector supplies defaults. */
export interface HeuristicOptions {
  /** Max heading levels to emit (default 6). */
  maxLevels?: number;
  /** A "title" longer than this many chars is treated as body text and ignored (default 120). */
  maxTitleLength?: number;
  /** Min ratio of candidate fontSize to body fontSize to qualify as a heading (default 1.15). */
  minHeadingSizeRatio?: number;
}

/** Options for parsing user-pasted "title + page number" TOC text. */
export interface PasteParseOptions {
  /**
   * Page offset added when converting a PRINTED page number to a 0-based physical
   * pageIndex. Default 0. Convention: pageIndex = printedPage + offset - 1.
   * Example: if printed "1" is the 15th sheet (physical index 14), set offset = 14.
   */
  offset?: number;
  /** Optional per-level regexes (level 0 = top). A line matching levelN regex gets level N+1. */
  levelPatterns?: (string | null)[];
}

/** Result of splitting a single pasted line into title + printed page number. */
export interface SplitLine {
  title: string;
  /** Printed page number parsed from the line, or null if none found. */
  page: number | null;
}
