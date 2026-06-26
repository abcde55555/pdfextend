import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';

export interface PdfViewHandle {
  scrollToPage(index: number, y?: number): void;
}

interface PdfViewProps {
  doc: PDFDocumentProxy;
  onCurrentPageChange(currentPageIndex: number): void;
  highlightQuery?: string;
}

interface PageState {
  readonly pageIndex: number;
  readonly page: PDFPageProxy;
  // PDF 原始尺寸（1倍 scale）
  readonly originalWidth: number;
  readonly originalHeight: number;
}

interface TextLayerSpan {
  readonly id: string;
  readonly text: string;
  readonly left: number;
  readonly top: number;
  readonly fontSize: number;
  readonly width: number;
}

function isTextItem(item: TextContent['items'][number]): item is TextItem {
  return 'str' in item && 'transform' in item;
}

function buildTextLayer(
  textContent: TextContent,
  scale: number,
  pageHeight: number,
): TextLayerSpan[] {
  return textContent.items.filter(isTextItem).map((item, index) => {
    const [, , , rawFontSize, x, y] = item.transform;
    const fontSize = Math.max(Math.abs(rawFontSize) * scale, 1);
    // PDF y origin is bottom-left; screen/CSS y origin is top-left.
    // pageHeight is the viewport height in screen pixels (PDF height * scale).
    return {
      id: `text-${index}`,
      text: item.str,
      left: x * scale,
      top: pageHeight - y * scale - fontSize,
      fontSize,
      width: Math.max(item.width * scale, 0),
    };
  });
}

function PageView({
  pageState,
  scale,
  highlightQuery,
}: {
  pageState: PageState;
  scale: number;
  highlightQuery?: string;
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [textLayer, setTextLayer] = useState<TextLayerSpan[]>([]);
  const lowerQuery = highlightQuery?.trim().toLowerCase();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return undefined;
    }

    // PageView renders a scaled canvas. We calculate viewport at render time
    // since scale can change without reloading page metadata.
    const viewport = pageState.page.getViewport({ scale });
    const outputScale = window.devicePixelRatio || 1;
    const context = canvas.getContext('2d');
    if (context === null) {
      return undefined;
    }

    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
    const renderTask: RenderTask = pageState.page.render({
      canvasContext: context,
      viewport,
    });
    let cancelled = false;

    void pageState.page.getTextContent().then((content) => {
      if (!cancelled) {
        setTextLayer(buildTextLayer(content, scale, pageState.originalHeight * scale));
      }
    });

    void renderTask.promise.catch((caughtError: unknown) => {
      if (
        !cancelled &&
        caughtError instanceof Error &&
        caughtError.name !== 'RenderingCancelledException'
      ) {
        throw caughtError;
      }
    });

    return () => {
      cancelled = true;
      renderTask.cancel();
    };
  }, [pageState.page, scale]);

  const scaledWidth = pageState.originalWidth * scale;
  const scaledHeight = pageState.originalHeight * scale;

  return (
    <div
      className="pdf-page"
      data-page-index={pageState.pageIndex}
      style={{ width: scaledWidth, height: scaledHeight }}
    >
      <canvas ref={canvasRef} aria-label={`Page ${pageState.pageIndex + 1}`} />
      <div className="text-layer">
        {textLayer.map((span) => {
          const isMatch =
            lowerQuery !== undefined &&
            lowerQuery.length >= 2 &&
            span.text.toLowerCase().includes(lowerQuery);
          return (
            <span
              key={span.id}
              className={isMatch ? 'search-match' : undefined}
              style={{
                left: span.left,
                top: span.top,
                fontSize: span.fontSize,
                width: span.width > 0 ? span.width : undefined,
              }}
            >
              {span.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export const PdfView = forwardRef<PdfViewHandle, PdfViewProps>(function PdfView(
  { doc, onCurrentPageChange, highlightQuery },
  ref,
): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<PageState[]>([]);
  const [scale, setScale] = useState(1.25);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set());

  // Load page metadata (viewport, dimensions) ONCE per document.
  // Scale changes do NOT trigger reloading - dimensions are scaled at render time.
  useEffect(() => {
    let cancelled = false;

    async function loadPages(): Promise<void> {
      const loadedPages: PageState[] = [];
      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        const page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        loadedPages.push({
          pageIndex: pageNumber - 1,
          page,
          originalWidth: viewport.width,
          originalHeight: viewport.height,
        });
      }

      if (!cancelled) {
        setPages(loadedPages);
      }
    }

    setPages([]);
    setVisiblePages(new Set());
    void loadPages();

    return () => {
      cancelled = true;
    };
  }, [doc]);

  // IntersectionObserver: only render pages near the viewport.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null || pages.length === 0) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        setVisiblePages((prev) => {
          const next = new Set(prev);
          for (const entry of entries) {
            const indexText = (entry.target as HTMLElement).dataset.pageIndex;
            if (indexText === undefined) {
              continue;
            }
            const index = Number.parseInt(indexText, 10);
            if (!Number.isFinite(index)) {
              continue;
            }
            if (entry.isIntersecting) {
              next.add(index);
            } else {
              // 关键修复：页离开视口时从渲染集中移除，释放内存
              next.delete(index);
            }
          }
          return next;
        });
      },
      { root: container, rootMargin: '400px' },
    );

    const placeholders = container.querySelectorAll('.pdf-page-placeholder');
    placeholders.forEach((p) => observer.observe(p));

    return () => {
      observer.disconnect();
    };
  }, [pages]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToPage(index: number, y?: number): void {
        const container = containerRef.current;
        if (container === null) {
          return;
        }
        const placeholder = container.querySelector<HTMLElement>(
          `.pdf-page-placeholder[data-page-index="${index}"]`,
        );
        if (placeholder === null) {
          return;
        }

        // PDF y=0 = bottom of page; screen y=0 = top of page.
        // The scrollbar offsetTop positions us at the page top; yOffset adds distance from top.
        const yOffset =
          typeof y === 'number'
            ? Math.max(placeholder.offsetHeight - y * scale, 0)
            : 0;
        container.scrollTo({
          top: placeholder.offsetTop + yOffset,
          behavior: 'smooth',
        });
      },
    }),
    [scale],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return undefined;
    }

    const handleScroll = (): void => {
      const placeholders = Array.from(
        container.querySelectorAll<HTMLElement>('.pdf-page-placeholder'),
      );
      const currentPage = placeholders
        .map((element) => ({
          element,
          distance: Math.abs(element.offsetTop - container.scrollTop),
        }))
        .sort((a, b) => a.distance - b.distance)[0]?.element;

      if (currentPage === undefined) {
        return;
      }

      const pageIndexText = currentPage.dataset.pageIndex;
      if (pageIndexText === undefined) {
        return;
      }

      const pageIndex = Number.parseInt(pageIndexText, 10);
      if (Number.isFinite(pageIndex)) {
        onCurrentPageChange(pageIndex);
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => {
      container.removeEventListener('scroll', handleScroll);
    };
  }, [onCurrentPageChange, pages]);

  const pageCountLabel = `${doc.numPages} page${doc.numPages === 1 ? '' : 's'}`;

  return (
    <div className="pdf-view">
      <div className="viewer-toolbar">
        <span>{pageCountLabel}</span>
        <label>
          Zoom
          <input
            type="range"
            min="0.6"
            max="2.2"
            step="0.05"
            value={scale}
            onChange={(event) =>
              setScale(Number.parseFloat(event.currentTarget.value))
            }
          />
          <span>{Math.round(scale * 100)}%</span>
        </label>
      </div>
      <div ref={containerRef} className="pdf-scroll-container">
        {pages.length === 0 ? (
          <div className="empty-viewer">Rendering pages…</div>
        ) : (
          pages.map((pageState) => {
            const scaledHeight = pageState.originalHeight * scale;
            return (
              <div
                key={pageState.pageIndex}
                className="pdf-page-placeholder"
                data-page-index={pageState.pageIndex}
                style={{ height: scaledHeight }}
              >
                {visiblePages.has(pageState.pageIndex) && (
                  <PageView pageState={pageState} scale={scale} highlightQuery={highlightQuery} />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
