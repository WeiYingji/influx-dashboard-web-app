import React, {useCallback, useMemo, useRef, useState} from "react";
import type {Calculation, QueryState, SubQueryState} from "./types";

import BucketDropdown from "./BucketSelector";
import CalculationSelector from "./Calculation";
import FieldBuilder from "./FieldBuilder";
import MeasurementDropdown from "./MeasurementSelector";
import PivotTool from "./PivotTool";
import RenameColumnsButton from "./RenameColumnsButton";
import TagSelector from "./TagSelector";
import TimeRangeSelector from "./TimeRangeSelector";

import {
  Calculator,
  ChevronDown,
  ChevronRight,
  Clock,
  Filter,
  List,
  SquarePen,
  X,
} from "lucide-react";
import ChipButton from "./ui/ChipButton";
import {Popover} from "./ui/Popover";
import Toolbar from "./ui/Toolbar";

export type SubQueryCardProps = {
  subQuery: SubQueryState;
  index: number;
  onUpdate: (updates: Partial<SubQueryState>) => void;
  onRemove?: () => void;
  showRemove: boolean;
  showTitle: boolean;
  // New props for popover management
  openPopover:
    | "bucket"
    | "measurement"
    | "tags"
    | "fields"
    | "time"
    | "rename"
    | "calculation"
    | "pivot"
    | null;
  onPopoverToggle: (
    popoverType:
      | "bucket"
      | "measurement"
      | "tags"
      | "fields"
      | "time"
      | "rename"
      | "calculation"
      | "pivot"
      | null,
  ) => void;
  onPopoverClose: () => void;
  onBuildQuery?: () => Promise<void>;
};

const toQueryState = (subQuery: SubQueryState): QueryState => ({
  bucket: subQuery.bucket,
  measurement: subQuery.measurement,
  fields: subQuery.fields,
  filters: subQuery.filters,
  calculation: subQuery.calculation,
  time: subQuery.time,
  limit: subQuery.limit,
  tagFilters: subQuery.tagFilters,
  tags: subQuery.tags ?? [],
  rename: subQuery.rename,
  groupBy: subQuery.groupBy,
});

export default function SubQueryCard({
  subQuery,
  index,
  onUpdate,
  onRemove,
  showRemove,
  showTitle,
  openPopover,
  onPopoverToggle,
  onPopoverClose,
  onBuildQuery,
}: SubQueryCardProps) {
  // For positioning measurement button
  const measurementBtnRef = useRef<HTMLButtonElement>(null);

  // Add collapse/expand state
  const [isExpanded, setIsExpanded] = useState(true);

  // Create a QueryState-compatible object for existing components
  const state = useMemo<QueryState>(() => toQueryState(subQuery), [subQuery]);

  const setState = useCallback<React.Dispatch<React.SetStateAction<QueryState>>>(
    (updates) => {
      const current = toQueryState(subQuery);
      const nextState = typeof updates === "function" ? updates(current) : updates;

      onUpdate({
        bucket: nextState.bucket,
        measurement: nextState.measurement,
        fields: nextState.fields,
        filters: nextState.filters,
        calculation: nextState.calculation,
        groupBy: nextState.groupBy ?? [],
        time: nextState.time,
        limit: nextState.limit,
        tagFilters: nextState.tagFilters,
        tags: nextState.tags,
        rename: nextState.rename,
      });
    },
    [onUpdate, subQuery],
  );

  // Helper function to toggle popovers - now uses parent state
  const togglePopover = (
    popoverName:
      | "bucket"
      | "measurement"
      | "tags"
      | "fields"
      | "time"
      | "rename"
      | "calculation"
      | "pivot"
      | null,
  ) => {
    onPopoverToggle(popoverName);
  };

  // Create summary for collapsed state
  const summary = useMemo(() => {
    const parts = [];
    if (state.bucket) parts.push(`Bucket: ${state.bucket}`);
    if (state.measurement) parts.push(`Measurement: ${state.measurement}`);
    if (state.fields.length) parts.push(`Tags: ${state.fields.length}`);

    // Check if filters exist without showing count
    const hasFilters = state.filters.some((g) => g?.rows?.length > 0);
    if (hasFilters) parts.push(`Filters: set`);

    return parts.join(" · ");
  }, [state]);

  return (
    <div className="border border-slate-200 bg-white rounded-lg shadow-sm">
      {/* SubQuery Header - only show if showTitle is true */}
      {showTitle && (
        <div
          className={`flex items-center justify-between px-4 py-3 bg-slate-50 rounded-t-lg ${
            isExpanded
              ? "border-b border-slate-200"
              : "border-b border-slate-200 rounded-bl-lg rounded-br-lg -mb-px"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setIsExpanded(!isExpanded);
              // Close all popovers when expanding/collapsing
              onPopoverClose();
            }}
            className="flex items-center gap-2 text-left"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
            <h3 className="font-medium text-slate-800">SubQuery -{index + 1}</h3>
            {!isExpanded && <div className="ml-3 text-xs text-slate-500">{summary}</div>}
          </button>

          {showRemove && onRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation(); // Prevent header click from interfering
                onRemove();
              }}
              className="text-slate-400 hover:text-red-600 p-1"
              title="Remove this SubQuery"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* SubQuery Body - always show if no title, otherwise only when expanded */}
      {(showTitle ? isExpanded : true) && (
        <div
          className="p-4 space-y-4"
          onClick={(e) => {
            // Close popovers when clicking in empty areas of SubQuery
            if (e.target === e.currentTarget) {
              onPopoverClose();
            }
          }}
        >
          {/* First row: Bucket + Measurement + Time */}
          <Toolbar>
            <div
              className="relative inline-block"
              data-bucket-dropdown
              onClick={(e) => {
                // Stop propagation to prevent parent click handlers
                e.stopPropagation();
                // Notify parent to close other popovers and open bucket if needed
                onPopoverToggle("bucket");
              }}
            >
              <BucketDropdown state={state} setState={setState} />
            </div>

            <div className="relative inline-block">
              <button
                ref={measurementBtnRef}
                type="button"
                onClick={() => togglePopover("measurement")}
                className="inline-flex items-center justify-center gap-1 border"
                style={{
                  width: 165,
                  height: 26,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: "#000",
                  background: "#FFF8DA",
                  opacity: 1,
                }}
              >
                <span className="text-[14px] leading-none font-medium" style={{color: "#0015FF"}}>
                  {state.measurement || "Measurement"}
                </span>
                {openPopover === "measurement" ? (
                  <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                    <path
                      d="M1 5L5 1L9 5"
                      stroke="#0015FF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                    <path
                      d="M1 1L5 5L9 1"
                      stroke="#0015FF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
              <MeasurementDropdown
                state={state}
                setState={setState}
                open={openPopover === "measurement"}
                setOpen={(v) => (v ? onPopoverToggle("measurement") : onPopoverClose())}
                anchorRef={measurementBtnRef as unknown as React.RefObject<HTMLElement>}
              />
            </div>

            {/* Time */}
            <div className="relative">
              <ChipButton
                icon={<Clock className="w-4 h-4" />}
                onClick={() => togglePopover("time")}
              >
                <span className="flex items-center gap-1">
                  {state.time.kind === "relative"
                    ? labelOf(state.time.value)
                    : state.time.kind === "absolute" && state.time.from && state.time.to
                      ? `${formatDateTime(state.time.from)} → ${formatDateTime(state.time.to)}`
                      : "Custom range"}
                  {openPopover === "time" ? (
                    <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                      <path
                        d="M1 5L5 1L9 5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                      <path
                        d="M1 1L5 5L9 1"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
              </ChipButton>

              <Popover
                open={openPopover === "time"}
                onClose={onPopoverClose}
                anchorClass="left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0"
                panelClass="md:w-[500px] w-[calc(100vw-32px)] max-w-[95vw] max-h-[70vh] overflow-y-auto"
                disableOutsideClick={true}
              >
                <TimeRangeSelector state={state} setState={setState} onDone={onPopoverClose} />
              </Popover>
            </div>
          </Toolbar>

          {/* Second row: Fields / Filter / Group / Calculation */}
          <Toolbar>
            {/* Tags */}
            <div className="relative">
              <ChipButton icon={<List className="w-4 h-4" />} onClick={() => togglePopover("tags")}>
                Tag{state.fields.length ? ` · ${state.fields.length}` : ""}
              </ChipButton>
              <Popover
                open={openPopover === "tags"}
                onClose={onPopoverClose}
                anchorClass="left-0"
                panelClass="w-auto"
              >
                <TagSelector state={state} setState={setState} />
              </Popover>
            </div>

            {/* Field */}
            <div className="relative">
              <ChipButton
                icon={<Filter className="w-4 h-4" />}
                onClick={() => togglePopover("fields")}
              >
                Field
              </ChipButton>
              <Popover
                open={openPopover === "fields"}
                onClose={onPopoverClose}
                anchorClass="left-0"
                panelClass="w-auto"
              >
                <FieldBuilder state={state} setState={setState} />
              </Popover>
            </div>

            {/* Calculation */}
            <div className="relative">
              <ChipButton
                icon={<Calculator className="w-4 h-4" />}
                onClick={() => togglePopover("calculation")}
              >
                {state.calculation
                  ? `Calculation · ${formatCalculationLabel(state.calculation)}`
                  : "Calculation"}
              </ChipButton>
              <Popover
                open={openPopover === "calculation"}
                onClose={onPopoverClose}
                anchorClass="left-0"
                panelClass="w-auto"
              >
                <CalculationSelector state={state} setState={setState} onSelect={onPopoverClose} />
              </Popover>
            </div>

            {/* Pivot */}
            <PivotTool
              subQuery={subQuery}
              open={openPopover === "pivot"}
              onToggle={() => togglePopover("pivot")}
              onClose={onPopoverClose}
              onUpdate={onUpdate}
              onBuildQuery={onBuildQuery}
            />

            {/* Rename */}
            <div className="relative">
              <ChipButton
                icon={<SquarePen className="w-4 h-4" />}
                onClick={() => togglePopover("rename")}
              >
                Rename
              </ChipButton>
              <Popover
                open={openPopover === "rename"}
                onClose={onPopoverClose}
                anchorClass="left-0"
                panelClass="w-[360px] p-4"
              >
                <div className="space-y-4">
                  <RenameColumnsButton
                    frameless
                    initialColumns={subQuery.rename}
                    bucket={subQuery.bucket}
                    measurement={subQuery.measurement}
                    timeRange={subQuery.time}
                    pivot={subQuery.pivot}
                    onRename={(columns) => {
                      const nextRename = Object.keys(columns).length ? columns : undefined;
                      onUpdate({rename: nextRename});
                    }}
                  />
                </div>
              </Popover>
            </div>
          </Toolbar>
        </div>
      )}
    </div>
  );
}

function formatCalculationLabel(calc: Calculation): string {
  const labelMap: Record<Calculation["fn"], string> = {
    mean: "Mean",
    sum: "Sum",
    min: "Min",
    max: "Max",
    count: "Count",
    difference: "Difference",
  };
  return labelMap[calc.fn] ?? calc.fn;
}

function labelOf(r: "-30m" | "-1h" | "-12h" | "-2d" | "-7d" | "-30d" | "-90d" | "-6mo") {
  const map: Record<string, string> = {
    "-30m": "Last 30 minutes",
    "-1h": "Last 1 hour",
    "-12h": "Last 12 hours",
    "-2d": "Last 2 days",
    "-7d": "Last 7 days",
    "-30d": "Last 30 days",
    "-90d": "Last 90 days",
    "-6mo": "Last 6 months",
  };
  return map[r] ?? r;
}

// Helper function to format datetime for display
function formatDateTime(dateTimeStr: string): string {
  if (!dateTimeStr) return "";
  try {
    // Convert "2024-01-15T14:30" to "01/15 14:30"
    const date = new Date(dateTimeStr);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${month}/${day} ${hours}:${minutes}`;
  } catch {
    return dateTimeStr;
  }
}
