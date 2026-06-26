# CONTRACTS — module boundaries for parallel implementation

Every implementer builds against these signatures and `src/core/types.ts`. Do not change a
signature without updating this file. Import types with `import type { ... } from '...'`
(the project uses `verbatimModuleSyntax`). Use `.ts`/`.tsx` extensions in relative imports
(`allowImportingTsExtensions`).

## Page-offset convention (CRITICAL — everyone must agree)

A book's printed page ≠ PDF physical page. The single source of truth:

```
pageIndex (0-based physical) = printedPage + offset - 1
```

- `printedPage` is the human page number (1-based) from pasted text or a book's TOC.
- `offset` is the user-calibrated delta. offset = 0 means printed page 1 == physical index 0.
- Worked example: if printed page "1" is actually the 15th sheet (physical index 14), set
  `offset = 14`. Then `pageIndex = 1 + 14 - 1 = 14`. ✓ Tests must encode exactly this equation.
- Heuristic detection works in physical indices directly, so its entries set `pageIndex` (no offset math).

## File ownership map (no two agents write the same file)

### Agent CORE — `src/core/` (pure TS, DOM-free, pdf.js-free)
- `src/core/page-number.ts`
  - `export function splitPageNumber(text: string): SplitLine`
    Splits "title .... 12" / "title (12)" / "title （12）" / "title【12】" / "《12》" / "[12]" / "<12>" into `{title, page}`.
    Strips trailing ` .-` from title. Returns `{title: text.trim(), page: null}` when no number found.
- `src/core/paste-parser.ts`
  - `export function parsePastedToc(text: string, opts?: PasteParseOptions): TocItem[]`
    Splits text into lines; each non-empty line → splitPageNumber; level via (a) `opts.levelPatterns`
    regex match (level0→1...), else (b) leading-whitespace indentation grouping; builds a `TocItem` tree.
    `pageIndex = page == null ? null : page + (opts.offset ?? 0) - 1`. `source: 'pasted'`. Stable ids.
- `src/core/toc-detector.ts`
  - `export function detectToc(pages: PageText[], opts?: HeuristicOptions): TocItem[]`
    Font-size clustering → body size = most common span size. Heading candidates: size ≥ body*ratio
    OR bold (fontName matches /bold|black|heavy/i) AND short line AND length ≤ maxTitleLength.
    Filter repeating header/footer (same text+y across many pages). Map distinct candidate sizes
    (desc) to levels 1..maxLevels. Numbering regex (`^第\s*[一二三四五六七八九十百\d]+\s*[章节]`,
    `^\d+(\.\d+)*\s`, `^[IVXLC]+\.`) can override level depth. Build tree. `source: 'heuristic'`,
    `pageIndex` = span's physical page, `y` = span.y.
  - `export function buildTree(flat: FlatTocEntry[]): TocItem[]` — shared helper, level list → nested tree.
- Tests: `src/core/*.test.ts` (vitest). Cover offset math, every page-number bracket format,
  indentation levels, regex levels, header/footer filtering, single-page and empty input.

### Agent INTEGRATION — `src/background/` + `src/pdf/`
- `src/background/service-worker.ts` — uses `chrome.webNavigation.onBeforeNavigate` (and/or DNR) to
  detect top-frame navigations whose URL ends in `.pdf` (http/https/file) and are NOT already our
  viewer, then redirect the tab to `chrome.runtime.getURL('src/viewer/viewer.html') + '?file=' + encodeURIComponent(url)`.
  Guard against redirect loops. Export nothing; side-effecting SW.
- `src/pdf/pdf-loader.ts`
  - `export async function loadPdf(url: string): Promise<PDFDocumentProxy>` — configures
    `GlobalWorkerOptions.workerSrc` to the bundled worker, returns the pdf.js document. Handles
    password callback minimally (throw a typed error for now).
    WORKER WIRING (Vite): import the worker URL so the bundler emits it, e.g.
    `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';` then
    `GlobalWorkerOptions.workerSrc = workerUrl;`. Import the API via
    `import * as pdfjsLib from 'pdfjs-dist';` (types: `import type { PDFDocumentProxy } from 'pdfjs-dist';`).
    The installed version is pdfjs-dist@4.10.38; worker file is `build/pdf.worker.min.mjs`.
  - `export async function extractPageText(doc: PDFDocumentProxy, pageIndex: number): Promise<PageText>` —
    adapts `getTextContent()` items into `TextSpan[]` (map transform→x/y, height→fontSize, fontName, width).
  - `export async function extractAllText(doc: PDFDocumentProxy): Promise<PageText[]>`.
- `src/pdf/outline.ts`
  - `export async function readOutline(doc: PDFDocumentProxy): Promise<TocItem[]>` — maps
    `doc.getOutline()` recursively to `TocItem[]` with `source: 'outline'`, resolving dest→pageIndex
    via `doc.getPageIndex(...)` when possible (else pageIndex null, keep `dest`).
- Type-only: import from `../core/types.ts`. Do NOT import React.

### Agent UI — `src/viewer/`
- `src/viewer/viewer.html` — minimal HTML with `<div id="root">` and `<script type="module" src="./main.tsx">`.
- `src/viewer/main.tsx` — React root mount.
- `src/viewer/App.tsx` — reads `?file=` from location, calls `loadPdf`, then in priority order:
  `readOutline` → if empty, `extractAllText` + `detectToc`. Holds `TocItem[]` state + page offset state.
- `src/viewer/components/PdfView.tsx` — renders pages to canvas + text layer; exposes scroll-to-page(index, y).
- `src/viewer/components/TocSidebar.tsx` — renders the `TocItem` tree; click → jump; supports manual
  edit (add/delete/change level/title → `source: 'manual'`); shows current-section highlight on scroll.
- `src/viewer/components/PastePanel.tsx` — textarea + offset input → `parsePastedToc` → sets TOC.
- May import from `core/` and `pdf/`. This is the only agent that writes `.tsx` and touches the DOM.

## Cross-cutting rules
- Strict TS, `noUnusedLocals`/`noUnusedParameters` on — no dead params.
- No `any` in exported signatures (internal `any` for pdf.js interop tolerated but prefer `unknown`).
- Deterministic ids: do not call `Math.random()` in core; derive ids from index/path (e.g. `t-0-1-2`).
- Everything must pass `npm run typecheck`, `npm test`, `npm run build`.
