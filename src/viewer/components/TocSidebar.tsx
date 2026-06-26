import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TocItem } from '../../core/types.ts';

interface TocSidebarProps {
  items: TocItem[];
  currentSectionId: string | null;
  onItemsChange(items: TocItem[]): void;
  onJump(item: TocItem): void;
}

type EditableField = 'title' | 'level';

function cloneTocItem(item: TocItem): TocItem {
  return { ...item, children: item.children.map(cloneTocItem) };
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

function buildManualId(items: TocItem[], parentId: string | null): string {
  const manualCount = flattenToc(items).filter(
    (item) => item.source === 'manual',
  ).length;
  const parentPart =
    parentId === null
      ? 'root'
      : parentId.replaceAll(/[^a-zA-Z0-9_-]/g, '-');
  return `manual-${parentPart}-${manualCount}`;
}

function updateItem(
  items: TocItem[],
  id: string,
  updater: (item: TocItem) => TocItem,
): TocItem[] {
  return items.map((item) => {
    if (item.id === id) {
      return updater(cloneTocItem(item));
    }
    return { ...item, children: updateItem(item.children, id, updater) };
  });
}

function addChildItem(
  items: TocItem[],
  parentId: string | null,
  child: TocItem,
): TocItem[] {
  if (parentId === null) {
    return [...items.map(cloneTocItem), child];
  }

  return items.map((item) => {
    if (item.id === parentId) {
      return {
        ...item,
        children: [...item.children.map(cloneTocItem), child],
      };
    }
    return { ...item, children: addChildItem(item.children, parentId, child) };
  });
}

function deleteItem(items: TocItem[], id: string): TocItem[] {
  return items
    .filter((item) => item.id !== id)
    .map((item) => ({ ...item, children: deleteItem(item.children, id) }));
}

function findItem(items: TocItem[], id: string): TocItem | null {
  for (const item of items) {
    if (item.id === id) {
      return item;
    }
    const found = findItem(item.children, id);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

// --- View Mode Node ---
function TocViewNode({
  item,
  currentSectionId,
  onJump,
  expandedIds,
  onToggleExpand,
}: {
  item: TocItem;
  currentSectionId: string | null;
  onJump(item: TocItem): void;
  expandedIds: Set<string>;
  onToggleExpand(id: string): void;
}): React.JSX.Element {
  const isCurrent = item.id === currentSectionId;
  const isExpanded = expandedIds.has(item.id);
  const hasChildren = item.children.length > 0;
  const displayPage = item.pageIndex === null ? null : item.pageIndex + 1;

  return (
    <li className="toc-node">
      <div
        className={`toc-row${isCurrent ? ' is-current' : ''}`}
        style={{ paddingLeft: (item.level - 1) * 12 }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="toc-expand-btn"
            onClick={() => onToggleExpand(item.id)}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="toc-expand-placeholder" />
        )}
        <button
          type="button"
          className="toc-title"
          disabled={displayPage === null}
          onClick={() => onJump(item)}
          title={
            displayPage === null
              ? 'No page target'
              : `Jump to page ${displayPage}`
          }
        >
          {item.title || 'Untitled'}
        </button>
        <span className="toc-meta">{displayPage ?? '—'}</span>
      </div>
      {hasChildren && isExpanded && (
        <ol className="toc-list nested">
          {item.children.map((child) => (
            <TocViewNode
              key={child.id}
              item={child}
              currentSectionId={currentSectionId}
              onJump={onJump}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ol>
      )}
    </li>
  );
}

// --- Edit Mode Node ---
function TocEditNode({
  item,
  onAdd,
  onDelete,
  onEdit,
  onJump,
  expandedIds,
  onToggleExpand,
}: {
  item: TocItem;
  onAdd(parentId: string): void;
  onDelete(id: string): void;
  onEdit(id: string, field: EditableField, value: string): void;
  onJump(item: TocItem): void;
  expandedIds: Set<string>;
  onToggleExpand(id: string): void;
}): React.JSX.Element {
  const hasChildren = item.children.length > 0;
  const isExpanded = expandedIds.has(item.id);
  const displayPage = item.pageIndex === null ? null : item.pageIndex + 1;

  return (
    <li className="toc-node toc-node-edit">
      <div className="toc-row toc-row-edit" style={{ paddingLeft: (item.level - 1) * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            className="toc-expand-btn"
            onClick={() => onToggleExpand(item.id)}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="toc-expand-placeholder" />
        )}
        <div className="toc-title-edit-wrapper">
          <input
            type="text"
            className="toc-title-input"
            value={item.title}
            onChange={(event) => onEdit(item.id, 'title', event.currentTarget.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="Enter title..."
          />
          <span className="toc-level-badge">L{item.level}</span>
        </div>
        <span className="toc-meta-edit">{displayPage ?? '—'}</span>
        <div className="toc-action-buttons">
          <button
            type="button"
            className="toc-action-btn level-up"
            onClick={(e) => {
              e.stopPropagation();
              if (item.level > 1) onEdit(item.id, 'level', String(item.level - 1));
            }}
            disabled={item.level <= 1}
            title="Decrease level"
          >
            ←
          </button>
          <button
            type="button"
            className="toc-action-btn level-down"
            onClick={(e) => {
              e.stopPropagation();
              if (item.level < 6) onEdit(item.id, 'level', String(item.level + 1));
            }}
            disabled={item.level >= 6}
            title="Increase level"
          >
            →
          </button>
          <button
            type="button"
            className="toc-action-btn add-child"
            onClick={(e) => {
              e.stopPropagation();
              onAdd(item.id);
            }}
            title="Add child"
          >
            +
          </button>
          <button
            type="button"
            className="toc-action-btn delete"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            title="Delete"
          >
            ✕
          </button>
        </div>
      </div>
      {hasChildren && isExpanded && (
        <ol className="toc-list nested">
          {item.children.map((child) => (
            <TocEditNode
              key={child.id}
              item={child}
              onAdd={onAdd}
              onDelete={onDelete}
              onEdit={onEdit}
              onJump={onJump}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ol>
      )}
    </li>
  );
}

function collectAllIds(items: TocItem[]): string[] {
  const ids: string[] = [];
  const visit = (node: TocItem): void => {
    ids.push(node.id);
    node.children.forEach(visit);
  };
  items.forEach(visit);
  return ids;
}

function collectLevel1Ids(items: TocItem[]): string[] {
  return items.map((item) => item.id);
}

export function TocSidebar({
  items,
  currentSectionId,
  onItemsChange,
  onJump,
}: TocSidebarProps): React.JSX.Element {
  const [isEditMode, setIsEditMode] = useState(false);
  const [manualTitle, setManualTitle] = useState('New section');
  const [manualPage, setManualPage] = useState('1');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const flatItems = useMemo(() => flattenToc(items), [items]);

  // 初始化：默认只展开一级标题
  useEffect(() => {
    setExpandedIds(new Set(collectLevel1Ids(items)));
  }, [items]);

  const handleToggleExpand = useCallback((id: string): void => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleExpandAll = useCallback((): void => {
    setExpandedIds(new Set(collectAllIds(items)));
  }, [items]);

  const handleCollapseAll = useCallback((): void => {
    setExpandedIds(new Set());
  }, []);

  const createManualItem = useCallback(
    (parentId: string | null): TocItem => {
      const parent = parentId === null ? null : findItem(items, parentId);
      const parsedPage = Number.parseInt(manualPage, 10);
      return {
        id: buildManualId(items, parentId),
        title: manualTitle.trim() || 'New section',
        level: parent === null ? 1 : parent.level + 1,
        pageIndex:
          Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage - 1 : null,
        source: 'manual',
        children: [],
      };
    },
    [items, manualPage, manualTitle],
  );

  const handleAdd = useCallback(
    (parentId: string | null): void => {
      onItemsChange(addChildItem(items, parentId, createManualItem(parentId)));
    },
    [createManualItem, items, onItemsChange],
  );

  const handleDelete = useCallback(
    (id: string): void => {
      onItemsChange(deleteItem(items, id));
    },
    [items, onItemsChange],
  );

  const handleEdit = useCallback(
    (id: string, field: EditableField, value: string): void => {
      onItemsChange(
        updateItem(items, id, (item) => {
          if (field === 'title') {
            return { ...item, title: value, source: 'manual' };
          }
          const parsedLevel = Number.parseInt(value, 10);
          return {
            ...item,
            level: Number.isFinite(parsedLevel)
              ? Math.min(Math.max(parsedLevel, 1), 6)
              : item.level,
            source: 'manual',
          };
        }),
      );
    },
    [items, onItemsChange],
  );

  return (
    <div className="toc-sidebar">
      <div className="toc-toolbar">
        <button
          type="button"
          className={`mode-toggle${isEditMode ? ' is-active' : ''}`}
          onClick={() => setIsEditMode(!isEditMode)}
        >
          {isEditMode ? '✓ Done' : '✏️ Edit'}
        </button>
        <button
          type="button"
          className="expand-btn"
          onClick={handleExpandAll}
          title="Expand all"
        >
          ⊞
        </button>
        <button
          type="button"
          className="expand-btn"
          onClick={handleCollapseAll}
          title="Collapse all"
        >
          ⊟
        </button>
      </div>

      {isEditMode && (
        <div className="toc-toolbar">
          <div className="manual-add-panel">
            <input
              aria-label="Manual section title"
              value={manualTitle}
              onChange={(event) => setManualTitle(event.currentTarget.value)}
            />
            <input
              aria-label="Manual section page"
              type="number"
              min="1"
              value={manualPage}
              onChange={(event) => setManualPage(event.currentTarget.value)}
            />
            <button type="button" onClick={() => handleAdd(null)}>
              Add root
            </button>
          </div>
        </div>
      )}

      <div className="toc-list-container">
        {flatItems.length === 0 ? (
          <div className="status-message">No TOC entries yet.</div>
        ) : (
          <ol className="toc-list">
            {items.map((item) =>
              isEditMode ? (
                <TocEditNode
                  key={item.id}
                  item={item}
                  onAdd={handleAdd}
                  onDelete={handleDelete}
                  onEdit={handleEdit}
                  onJump={onJump}
                  expandedIds={expandedIds}
                  onToggleExpand={handleToggleExpand}
                />
              ) : (
                <TocViewNode
                  key={item.id}
                  item={item}
                  currentSectionId={currentSectionId}
                  onJump={onJump}
                  expandedIds={expandedIds}
                  onToggleExpand={handleToggleExpand}
                />
              ),
            )}
          </ol>
        )}
      </div>
    </div>
  );
}
