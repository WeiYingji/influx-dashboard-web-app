import {ChevronDown, ChevronRight, MoreVertical, Plus} from "lucide-react";
import React, {forwardRef, useImperativeHandle, useState} from "react";
import FluxPreview from "./FluxPreview";
import GrafanaPanel from "./GrafanaPanel";
import SubQueryCard from "./SubQueryCard";
import ViewOption from "./ViewOption";
import type {QueryParameters} from "./types";
import {useQueryBuilderState} from "./useQueryBuilderState";

export type QueryBuilderProps = {
  /** Card title */
  title?: string;
  /** Query ID for drag-and-drop */
  queryId?: string;
  /** Remove current card */
  onRemove?: () => void;
  /** Whether initially expanded (default false) */
  defaultOpen?: boolean;
  /** Callback when any popover opens */
  onPopoverOpen?: () => void;
  /** Callback when title changes */
  onTitleChange?: (newTitle: string) => void;
  /** Callback when save is requested */
  onSave?: () => void;
  /** Whether this is a new query that should start in edit mode */
  isNewQuery?: boolean;
  /** Whether the component is in loading state */
  isLoading?: boolean;
  /** Persisted query parameters (subQueries, view preferences, etc.) */
  params?: QueryParameters;
  /** Notify parent when query parameters change */
  onParamsChange?: (params: QueryParameters) => void;
  /** Whether there are unsaved changes for this query */
  hasUnsavedChanges?: boolean;
  /** Drag handle attributes for drag-and-drop */
  dragHandleProps?: Record<string, unknown>;
};

export type QueryBuilderRef = {
  closeAllPopovers: () => void;
};

const QueryBuilder = forwardRef<QueryBuilderRef, QueryBuilderProps>(function QueryBuilder(
  {
    title,
    // queryId is used for drag-and-drop identification
    onRemove,
    defaultOpen = false,
    onPopoverOpen,
    onTitleChange,
    onSave,
    isNewQuery = false,
    isLoading = false,
    params,
    onParamsChange,
    hasUnsavedChanges = false,
    dragHandleProps,
  },
  ref,
) {
  const {
    subQueries,
    addSubQuery,
    updateSubQuery,
    removeSubQuery,
    summary,
    viewType,
    changeViewType,
    panelType,
    changePanelType,
    fluxCode,
    building,
    buildError,
    isQueryReady,
    tablePanelData,
    tablePanelLoading,
    tablePanelError,
    graphPanelData,
    graphPanelLoading,
    graphPanelError,
    triggerQuery,
    // buildFluxOnly,
  } = useQueryBuilderState({
    params,
    onParamsChange,
  });

  const [openBody, setOpenBody] = useState<boolean>(defaultOpen);
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(isNewQuery);
  const [editingTitle, setEditingTitle] = useState<string>(title || "");
  const titleInputRef = React.useRef<HTMLInputElement>(null);
  const [openPopover, setOpenPopover] = useState<{
    subQueryId: string | null;
    popoverType:
      | "bucket"
      | "measurement"
      | "tags"
      | "fields"
      | "time"
      | "rename"
      | "calculation"
      | "pivot"
      | null;
  }>({
    subQueryId: null,
    popoverType: null,
  });

  const closeAllPopovers = React.useCallback(() => {
    setOpenPopover({subQueryId: null, popoverType: null});
  }, []);
  const startTitleEdit = () => {
    setIsEditingTitle(true);
    setEditingTitle(title || "");
  };

  const saveTitleEdit = () => {
    if (editingTitle.trim()) {
      onTitleChange?.(editingTitle.trim());
    }
    setIsEditingTitle(false);
  };

  const cancelTitleEdit = () => {
    setEditingTitle(title || "");
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      saveTitleEdit();
    } else if (e.key === "Escape") {
      cancelTitleEdit();
    }
  };

  const handlePopoverToggle = React.useCallback(
    (subQueryId: string, popoverType: typeof openPopover.popoverType) => {
      if (openPopover.subQueryId === subQueryId && openPopover.popoverType === popoverType) {
        setOpenPopover({subQueryId: null, popoverType: null});
      } else {
        onPopoverOpen?.();
        setOpenPopover({subQueryId, popoverType});
      }
    },
    [onPopoverOpen, openPopover],
  );

  const handleAddSubQuery = () => {
    closeAllPopovers();
    addSubQuery();
  };

  const handleRemoveSubQuery = (id: string) => {
    closeAllPopovers();
    removeSubQuery(id);
  };

  // Note: Removed the useEffect that closed popovers on subQueries change
  // This was causing popovers to close after every tag/filter selection
  // Popovers now stay open for continuous selection

  React.useEffect(() => {
    if (isNewQuery && isEditingTitle && titleInputRef.current) {
      titleInputRef.current.select();
    }
  }, [isNewQuery, isEditingTitle]);

  useImperativeHandle(ref, () => ({
    closeAllPopovers,
  }));

  React.useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as Element;
      const isInsideTimeSelector = target.closest("[data-time-selector]");
      if (isInsideTimeSelector) {
        return;
      }

      const isBucketClick = target.closest("[data-bucket-dropdown]");
      if (isBucketClick && openPopover.popoverType !== null) {
        closeAllPopovers();
        onPopoverOpen?.();
      }
    };

    document.addEventListener("click", handleDocumentClick);
    return () => {
      document.removeEventListener("click", handleDocumentClick);
    };
  }, [closeAllPopovers, openPopover.popoverType, onPopoverOpen]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow">
      <div
        className={`flex items-center justify-between px-4 py-2 border-b ${
          !openBody ? "rounded-bl-lg rounded-br-lg -mb-px" : ""
        }`}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {/* Drag handle with MoreVertical icon */}
          <div
            {...dragHandleProps}
            className="flex items-center justify-center cursor-grab active:cursor-grabbing hover:bg-slate-200 rounded p-1 transition-colors flex-shrink-0"
            title="Drag to move query"
          >
            <MoreVertical className="w-4 h-4 text-slate-500" />
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenBody((v) => !v);
              closeAllPopovers();
            }}
            className="flex items-center gap-2 text-left flex-1 min-w-0"
            title={openBody ? "Collapse" : "Expand"}
          >
            {openBody ? (
              <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
            )}
            <div className="font-semibold text-slate-800 flex-1 min-w-0">
              {isEditingTitle ? (
                <input
                  ref={titleInputRef}
                  type="text"
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onKeyDown={handleTitleKeyDown}
                  onBlur={saveTitleEdit}
                  placeholder="Enter query name"
                  className="bg-transparent border-none outline-none font-semibold text-slate-800 placeholder-gray-400 w-full"
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    startTitleEdit();
                  }}
                  // Match the previous block-level styling but shrink to text width/height,
                  // maintain vertical alignment by keeping 'block' but using 'w-fit'
                  className="cursor-text block w-fit truncate align-middle"
                  style={{lineHeight: "inherit"}}
                >
                  {title || "Untitled Query"}
                </span>
              )}
            </div>
            {!openBody && (
              <div className="ml-3 text-xs text-slate-500 flex-shrink-0 pr-4">{summary}</div>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <span className="text-xs text-amber-600" title="There are unsaved changes">
              Unsaved
            </span>
          )}
          {onSave && (
            <button
              type="button"
              onClick={() => {
                closeAllPopovers();
                onSave();
              }}
              disabled={isLoading}
              className="px-3 py-1 text-sm rounded bg-green-100 hover:bg-green-200 text-green-700 disabled:bg-gray-100 disabled:text-gray-400"
            >
              {isLoading ? "Saving..." : "Save"}
            </button>
          )}
          {subQueries.length === 1 && (
            <button
              type="button"
              onClick={async () => {
                closeAllPopovers();
                await triggerQuery("run");
              }}
              className="px-3 py-1 text-sm rounded bg-yellow-100 hover:bg-yellow-200 text-yellow-700"
            >
              Run
            </button>
          )}
          {subQueries.length > 1 && (
            <button
              type="button"
              onClick={async () => {
                closeAllPopovers();
                await triggerQuery("union");
              }}
              className="px-3 py-1 text-sm rounded bg-yellow-100 hover:bg-yellow-200 text-yellow-700"
            >
              Union
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={() => {
                closeAllPopovers();
                onRemove();
              }}
              className="text-slate-400 hover:text-red-600"
              title="Remove this query"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {openBody && (
        <div
          className="p-6 space-y-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeAllPopovers();
            }
          }}
        >
          {subQueries.map((subQuery, index) => (
            <SubQueryCard
              key={subQuery.id}
              subQuery={subQuery}
              index={index}
              onUpdate={(updates) => updateSubQuery(subQuery.id, updates)}
              onRemove={subQueries.length > 1 ? () => handleRemoveSubQuery(subQuery.id) : undefined}
              showRemove={subQueries.length > 1}
              showTitle={subQueries.length > 1}
              openPopover={openPopover.subQueryId === subQuery.id ? openPopover.popoverType : null}
              onPopoverToggle={(popoverType) => handlePopoverToggle(subQuery.id, popoverType)}
              onPopoverClose={closeAllPopovers}
              // onBuildQuery={buildFluxOnly}
            />
          ))}

          <button
            type="button"
            onClick={handleAddSubQuery}
            className="w-full flex items-center justify-center gap-2 py-2 border-2 border-dashed border-slate-300 rounded-lg text-slate-600 hover:border-slate-400 hover:text-slate-700 transition-colors"
          >
            <Plus className="w-5 h-5 font-bold text-black" strokeWidth={3} />
          </button>

          <div className="flex justify-end">
            <div className="w-[240px] h-[32px] pr-4">
              <ViewOption viewType={viewType} onViewTypeChange={changeViewType} />
            </div>
          </div>

          <div className="relative">
            <div className={viewType === "flux" ? "block" : "hidden"}>
              <FluxPreview
                fluxCode={fluxCode}
                building={building}
                buildError={buildError}
                isQueryReady={isQueryReady}
              />
            </div>

            <div className={viewType === "table" ? "block" : "hidden"}>
              <GrafanaPanel
                panelData={tablePanelData}
                panelLoading={tablePanelLoading}
                panelError={tablePanelError}
                viewType="table"
                fluxCode={fluxCode}
              />
            </div>

            <div className={viewType === "graph" ? "block" : "hidden"}>
              <GrafanaPanel
                panelData={graphPanelData}
                panelLoading={graphPanelLoading}
                panelError={graphPanelError}
                viewType="graph"
                panelType={panelType}
                fluxCode={fluxCode}
                onPanelTypeChange={changePanelType}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default QueryBuilder;
