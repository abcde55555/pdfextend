# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

**M0/M1 MVP implemented — A/B/C done.** The full browser-extension reader skeleton + TOC generation + coordinate fix + lazy loading is built and passing all checks (typecheck, 21 unit tests, production build).

## Commands

| Task | Command |
|------|---------|
| Dev (with HMR) | `npm run dev` |
| Production build | `npm run build` |
| Typecheck only | `npm run typecheck` |
| Run all tests | `npm run test` |
| Run tests in watch mode | `npm run test:watch` |

After `npm run build`, the extension is in `dist/`. Load it in Chrome/Edge at `chrome://extensions` → Developer mode → Load unpacked → select `dist/`.

## What this is

A **Chrome/Edge (Manifest V3) browser extension** that takes over PDF rendering with its own bundled pdf.js. Primary feature: **auto-generate a table-of-contents (TOC) outline** for PDFs that lack bookmarks. Built to be a controllable base for later features (annotation, search, AI summarization).

## Locked-in decisions

- **Self-built reader (route B), not a side-panel.** The browser's built-in PDF viewer (PDFium) is a black box — content scripts cannot inject into it. The extension intercepts `*.pdf` navigation and redirects to its own `viewer.html` that renders with bundled pdf.js. Nearly every planned feature (precise jump, highlight, annotation) depends on controlling the render layer, so the side-panel approach was rejected.
- **Target: Chrome/Edge only** (shared Chromium core). Not Firefox.
- **Stack: React + TypeScript + Vite** (plan to use CRXJS for MV3 packaging).
- **TOC detection is heuristic-first.** No LLM dependency initially; AI-assisted heading detection is a later optional feature.

## Architecture

Three layers — see `PLANNING.md` §2 for the full diagram and the `TocItem` data structure. Source files:

- **`src/background/service-worker.ts`** — intercepts `*.pdf` navigation → redirects to `viewer.html?file=<url>`. Checks `frameId === 0` (top frame only) and skips extension-origin URLs to avoid redirect loops.
- **`src/viewer/` (React app)** — `viewer.html` / `main.tsx` / `App.tsx` + `components/PdfView.tsx` (canvas+text layer renderer with zoom), `components/TocSidebar.tsx` (tree + manual edit), `components/PastePanel.tsx` (text → TOC).
- **`src/pdf/` — `pdf-loader.ts` (pdf.js worker wiring + `extractPageText` / `extractAllText`), `outline.ts` (recursive `getOutline()` → `TocItem[]`).
- **`src/core/` (pure TypeScript, no React/DOM deps)** — `page-number.ts` (multi-format page parser), `paste-parser.ts` (indentation/regex level → tree), `toc-detector.ts` (heuristic heading detection). All unit-tested. **Keep all parsing/detection logic here, not in components.**

## Core domain logic (where the real work is)

- **TOC has four sources**, in priority order, unified into one `TocItem` tree (`source` field): `outline` (existing PDF bookmarks via `pdfDocument.getOutline()`) → `heuristic` (auto-detected) → `pasted` (user-pasted TOC text, fallback for scanned/no-text-layer PDFs) → `manual` (user edits).
- **Heuristic detection** (`PLANNING.md` §3): font-size clustering to find body size, then heading candidates from larger size / bold / short line / leading whitespace / numbering regex (`第X章`, `1.2.3`), mapped to levels. Never assume 100% accuracy — manual edit UI is mandatory.
- **Page-number offset is a real trap** (`PLANNING.md` §3b.1): a book's printed page ≠ PDF physical page (e.g. "page 1" is PDF page 15). Apply a user-calibrated `offset` to every `pageIndex`. Also port pdfdir's multi-format page-number regex (`(12)` `[12]` `（12）` `【12】` `《12》` etc.).

## Constraints that will bite

- `file://` PDFs require the user to enable "Allow access to file URLs" in extension details — guide them on first run.
- Scanned/image-only PDFs have no text layer → heuristics fail. The pasted-text mode is the intended fallback.
- pdf.js ships its own worker (`pdf.worker.js`) — bundle it correctly.
- Writing bookmarks back into a PDF (optional export) uses `pdf-lib`, which has no high-level outline API — bookmark dicts must be constructed by hand. Verify feasibility before committing to scope.

## Known gaps / follow-up

- **No in-browser smoke test yet.** Chrome launched with the extension in this headless environment but the GPU process crashed (environment limitation, not extension-related). The build produces valid `dist/` — test by loading it as an unpacked extension on a real desktop.
- **Pasted text edge case.** The fallback page-number regex `^(.*?)(?<page>\d+)\s*$` can mis-extract digits embedded in titles (e.g. "Appendix A1" → page 1). In practice most pasted TOC has a separator, but test coverage for this is light.
- **No React error boundary.** Unhandled render errors in the viewer will crash the whole app. Add a boundary for graceful degradation.
- **Text layer precision for rotated PDFs.** The coordinate flip in `buildTextLayer` assumes standard upright pages. For rotated PDFs the text layer positioning will be off — the full fix is applying `Util.transform(viewport.transform, item.transform)` per text span.

## Note on tooling environment

`WebFetch`/`WebSearch` fail in this environment (a pre-fetch validation call to `claude.ai` is blocked by the network). Shell egress works fine — use `curl` via Bash to fetch URLs / GitHub API instead.
