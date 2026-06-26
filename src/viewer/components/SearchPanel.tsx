import { useMemo, useState } from 'react';
import type { PageText } from '../../core/types.ts';

export interface SearchResult {
  pageIndex: number;
  index: number;
  text: string;
  y: number;
}

interface SearchPanelProps {
  pages: PageText[];
  query: string;
  onQueryChange(query: string): void;
  onJumpToMatch(result: SearchResult): void;
}

export function SearchPanel({ pages, query, onQueryChange, onJumpToMatch }: SearchPanelProps): React.JSX.Element {
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const matches = useMemo((): SearchResult[] => {
    const searchQuery = query.trim().toLowerCase();
    if (searchQuery.length < 2) {
      return [];
    }

    const results: SearchResult[] = [];
    for (const page of pages) {
      for (const span of page.spans) {
        const lowerText = span.str.toLowerCase();
        if (lowerText.includes(searchQuery)) {
          results.push({
            pageIndex: page.pageIndex,
            index: results.length,
            text: span.str.trim(),
            y: span.y,
          });
        }
      }
    }
    return results;
  }, [pages, query]);

  const handleItemClick = (index: number): void => {
    setActiveIndex(index);
    onJumpToMatch(matches[index]);
  };

  return (
    <div className="search-panel">
      <div className="search-input-row">
        <input
          type="search"
          placeholder="Search in PDF (2+ chars)"
          value={query}
          onChange={(event) => {
            onQueryChange(event.currentTarget.value);
            setActiveIndex(-1);
          }}
          className="search-input-full"
        />
      </div>

      <div className="search-stats">
        {matches.length > 0 && <span>Found {matches.length} matches</span>}
      </div>

      <div className="search-results-list">
        {matches.map((match, index) => (
          <button
            key={index}
            type="button"
            className={`search-result-item${index === activeIndex ? ' is-active' : ''}`}
            onClick={() => handleItemClick(index)}
          >
            <span className="result-page-badge">P.{match.pageIndex + 1}</span>
            <span className="result-text">
              {match.text.length > 60 ? match.text.substring(0, 60) + '...' : match.text}
            </span>
          </button>
        ))}
        {query.length >= 2 && matches.length === 0 && (
          <div className="empty-results">No matches found</div>
        )}
      </div>
    </div>
  );
}
