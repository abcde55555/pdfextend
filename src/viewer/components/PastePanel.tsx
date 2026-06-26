import { useMemo, useState } from 'react';
import { parsePastedToc } from '../../core/paste-parser.ts';
import type { TocItem } from '../../core/types.ts';

interface PastePanelProps {
  offset: number;
  onResult(items: TocItem[], offset: number): void;
}

export function PastePanel({ offset, onResult }: PastePanelProps): React.JSX.Element {
  const [text, setText] = useState('');
  const [offsetText, setOffsetText] = useState(String(offset));

  const parsedOffset = useMemo(() => {
    const parsed = Number.parseInt(offsetText, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [offsetText]);

  const preview = useMemo(() => parsePastedToc(text, { offset: parsedOffset }), [parsedOffset, text]);

  return (
    <section className="paste-panel" aria-label="Paste table of contents">
      <label>
        Pasted TOC text
        <textarea
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          placeholder="Chapter 1 .... 1&#10;  Section 1.1 .... 3"
          rows={8}
        />
      </label>
      <div className="paste-actions">
        <label>
          Offset
          <input
            type="number"
            value={offsetText}
            onChange={(event) => setOffsetText(event.currentTarget.value)}
          />
        </label>
        <button type="button" onClick={() => onResult(preview, parsedOffset)} disabled={text.trim().length === 0}>
          Use pasted TOC
        </button>
      </div>
      <div className="paste-preview" aria-live="polite">
        {preview.length} entr{preview.length === 1 ? 'y' : 'ies'} parsed
      </div>
    </section>
  );
}
