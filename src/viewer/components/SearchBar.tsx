import { useCallback, useMemo, useState } from 'react';
import type { PageText } from '../../core/types.ts';

export interface SearchResult {
  pageIndex: number;
  index: number;
  text: string;
  y: number;
}

interface SearchBarProps {
  pages: PageText[];
  query: string;
  onQueryChange(query: string): void;
  onJumpToMatch(result: SearchResult): void;
}

export function SearchBar({ pages, query, onQueryChange, onJumpToMatch }: SearchBarProps): React.JSX.Element {
  const [matchIndex, setMatchIndex] = useState(0);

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
            text: span.str,
            y: span.y,
          });
        }
      }
    }
    return results;
  }, [pages, query]);

  const goToMatch = useCallback(
    (direction: 1 | -1): void => {
      if (matches.length === 0) {
        return;
      }
      const nextIndex = (matchIndex + direction + matches.length) % matches.length;
      setMatchIndex(nextIndex);
      onJumpToMatch(matches[nextIndex]);
    },
    [matches, matchIndex, onJumpToMatch],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === 'Enter') {
        event.preventDefault();
        goToMatch(1);
      }
    },
    [goToMatch],
  );

  return (
    <div className="search-bar">
      <input
        type="search"
        placeholder="Search in PDF (2+ chars)"
        value={query}
        onChange={(event) => {
          onQueryChange(event.currentTarget.value);
          setMatchIndex(0);
        }}
        onKeyDown={handleKeyDown}
      />
      <div className="search-controls">
        <span className="match-count">
          {matches.length > 0 ? `${matchIndex + 1}/${matches.length}` : ''}
        </span>
        <button
          type="button"
          onClick={() => goToMatch(-1)}
          disabled={matches.length === 0}
          aria-label="Previous match"
        >
          ↑
        </button>
        <button
          type="button"
          onClick={() => goToMatch(1)}
          disabled={matches.length === 0}
          aria-label="Next match"
        >
          ↓
        </button>
      </div>
    </div>
  );
}
