import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { runDetectionInWorker } from '../core/worker-client.ts';
import type { PageText, TocItem } from '../core/types.ts';
import { extractAllText, loadPdf } from '../pdf/pdf-loader.ts';
import { readOutline } from '../pdf/outline.ts';
import { PastePanel } from './components/PastePanel.tsx';
import { PdfView, type PdfViewHandle } from './components/PdfView.tsx';
import { SearchPanel, type SearchResult } from './components/SearchPanel.tsx';
import { TocSidebar } from './components/TocSidebar.tsx';

function getFileParam(): string | null {
  const params = new URLSearchParams(window.location.search);
  const file = params.get('file');
  return file && file.trim().length > 0 ? file : null;
}

function flattenToc(items: TocItem[]): TocItem[] {
  const flattened: TocItem[] = [];
  const visit = (item: TocItem): void => {
    flattened.push(item);
    item.children.forEach(visit);
  };
  items.forEach(visit);
  return flattened;
}

export function App(): React.JSX.Element {
  const fileUrl = useMemo(() => getFileParam(), []);
  const pdfViewRef = useRef<PdfViewHandle>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageText, setPageText] = useState<PageText[]>([]);
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  const [offset, setOffset] = useState(0);
  const [currentSectionId, setCurrentSectionId] = useState<string | null>(null);
  const [isPastePanelOpen, setIsPastePanelOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'toc' | 'search'>('toc');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadDocument(url: string): Promise<void> {
      setIsLoading(true);
      setError(null);
      setDoc(null);
      setTocItems([]);
      setCurrentSectionId(null);

      try {
        const loadedDoc = await loadPdf(url);
        if (cancelled) {
          return;
        }
        setDoc(loadedDoc);

        // 先提取全文用于搜索功能（无论有没有书签）
        const pages = await extractAllText(loadedDoc);
        if (cancelled) {
          return;
        }
        setPageText(pages);

        const outlineItems = await readOutline(loadedDoc);
        if (cancelled) {
          return;
        }

        if (outlineItems.length > 0) {
          setTocItems(outlineItems);
        } else {
          // 没有书签时才自动生成目录
          setTocItems(await runDetectionInWorker(pages));
        }
      } catch (caughtError) {
        if (!cancelled) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Failed to load PDF.',
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    if (fileUrl === null) {
      setError('No PDF file URL was provided.');
      return () => {
        cancelled = true;
      };
    }

    void loadDocument(fileUrl);

    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  const flatTocItems = useMemo(() => flattenToc(tocItems), [tocItems]);

  const handleJump = useCallback((item: TocItem): void => {
    if (item.pageIndex === null) {
      return;
    }
    pdfViewRef.current?.scrollToPage(item.pageIndex, item.y);
    setCurrentSectionId(item.id);
  }, []);

  const handleCurrentPageChange = useCallback(
    (pageIndex: number): void => {
      const visibleItem = flatTocItems
        .filter((item) => item.pageIndex !== null && item.pageIndex <= pageIndex)
        .at(-1);
      setCurrentSectionId(visibleItem?.id ?? null);
    },
    [flatTocItems],
  );

  const handlePasteResult = useCallback(
    (items: TocItem[], nextOffset: number): void => {
      setOffset(nextOffset);
      setTocItems(items);
      setIsPastePanelOpen(false);
      setCurrentSectionId(null);
    },
    [],
  );

  const handleJumpToMatch = useCallback((result: SearchResult): void => {
    pdfViewRef.current?.scrollToPage(result.pageIndex, result.y);
  }, []);

  return (
    <main className="app-shell">
      <aside className="sidebar-shell" aria-label="Table of contents">
        <div className="sidebar-header">
          <div>
            <h1>PDFExtend</h1>
            {fileUrl !== null && <p title={fileUrl}>{fileUrl}</p>}
          </div>
          <button
            type="button"
            onClick={() => setIsPastePanelOpen((isOpen) => !isOpen)}
          >
            {isPastePanelOpen ? 'Close paste' : '📄 Paste TOC'}
          </button>
        </div>

        {isPastePanelOpen && (
          <PastePanel offset={offset} onResult={handlePasteResult} />
        )}

        {isLoading && <div className="status-message">Loading PDF…</div>}
        {error !== null && (
          <div className="status-message error-message">{error}</div>
        )}

        <div className="sidebar-tabs">
          <button
            type="button"
            className={`sidebar-tab${activeTab === 'toc' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('toc')}
          >
            📑 目录
          </button>
          <button
            type="button"
            className={`sidebar-tab${activeTab === 'search' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('search')}
          >
            🔍 搜索
          </button>
        </div>

        <div className="tab-content-scroll">
          {activeTab === 'toc' && (
            <TocSidebar
              items={tocItems}
              currentSectionId={currentSectionId}
              onItemsChange={setTocItems}
              onJump={handleJump}
            />
          )}
          {activeTab === 'search' && (
            <SearchPanel
              pages={pageText}
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onJumpToMatch={handleJumpToMatch}
            />
          )}
        </div>
      </aside>

      <section className="viewer-shell" aria-label="PDF pages">
        {doc === null ? (
          <div className="empty-viewer">
            {isLoading ? 'Preparing document…' : 'No document loaded.'}
          </div>
        ) : (
          <PdfView
            ref={pdfViewRef}
            doc={doc}
            onCurrentPageChange={handleCurrentPageChange}
            highlightQuery={searchQuery}
          />
        )}
      </section>
    </main>
  );
}
