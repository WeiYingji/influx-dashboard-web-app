import {Table} from "lucide-react";
import React, {useEffect, useMemo, useState} from "react";
import Select from "react-select";

import {listTags} from "./data";
import type {SubQueryState} from "./types";
import ChipButton from "./ui/ChipButton";
import {Popover} from "./ui/Popover";

type PivotToolProps = {
  subQuery: SubQueryState;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onUpdate: (updates: Partial<SubQueryState>) => void;
  onBuildQuery?: () => Promise<void>; // Callback to trigger query build
};

const colors = [
  "#FEF3C7", // yellow-100
  "#FDE68A", // yellow-200
  "#FCD34D", // yellow-300
  "#FBBF24", // yellow-400
];
const defaultParams = {
  rowKey: [] as string[],
  columnKey: [] as string[],
  valueKey: "_value",
};

const builtInFields = ["_start", "_stop", "_time", "_field", "_measurement"];

export default function PivotTool({
  subQuery,
  open,
  onToggle,
  onClose,
  onUpdate,
  onBuildQuery,
}: PivotToolProps) {
  const [pivotParams, setPivotParams] = useState(defaultParams);
  const [tagKeys, setTagKeys] = useState<string[]>([]);
  const [pivotLoading, setPivotLoading] = useState(false);
  const [pivotError, setPivotError] = useState<string | null>(null);

  // Initialize pivot params from existing subQuery pivot config if it exists
  useEffect(() => {
    if (subQuery.pivot) {
      setPivotParams({
        rowKey: subQuery.pivot.rowKeys,
        columnKey: subQuery.pivot.columnKeys,
        valueKey: subQuery.pivot.valueKeys,
      });
    }
  }, [subQuery.pivot]);

  // Compute options for row keys and column keys
  const rowKeyOptions = useMemo(() => {
    const combinedKeys = [...builtInFields, ...tagKeys];
    return combinedKeys.map((key) => ({
      value: key,
      label: key,
    }));
  }, [tagKeys]);

  const columnKeyOptions = useMemo(() => {
    const combinedKeys = [...builtInFields, ...tagKeys];
    return combinedKeys.map((key) => ({
      value: key,
      label: key,
    }));
  }, [tagKeys]);

  const canRunPivot = Boolean(subQuery.bucket && subQuery.measurement);

  useEffect(() => {
    let cancelled = false;

    if (!subQuery.bucket || !subQuery.measurement) {
      setTagKeys([]);
      setPivotParams(defaultParams);
      setPivotError(null);
      if (open) {
        onClose();
      }
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      try {
        const keys = await listTags(subQuery.bucket, subQuery.measurement, subQuery.time);
        if (cancelled) return;

        // Ensure keys is an array and has values
        const validKeys = Array.isArray(keys) ? keys : [];
        setTagKeys(validKeys);
      } catch (error) {
        if (!cancelled) {
          setTagKeys([]);
          setPivotError(error instanceof Error ? error.message : "Failed to load fields");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [subQuery.bucket, subQuery.measurement, subQuery.time, open, onClose]);

  useEffect(() => {
    if (!open) return;
    setPivotError(null);
  }, [open]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canRunPivot) {
      setPivotError("Select a bucket and measurement first.");
      return;
    }

    if (!pivotParams.rowKey.length || !pivotParams.columnKey.length) {
      setPivotError("Row Keys and Column Keys are required.");
      return;
    }

    setPivotLoading(true);
    setPivotError(null);

    try {
      // Update parent component's pivot configuration first
      onUpdate({
        pivot: {
          rowKeys: pivotParams.rowKey,
          columnKeys: pivotParams.columnKey,
          valueKeys: "_value",
          timeTag: "_time",
          fieldTag: "_field",
          valueField: "_value",
        },
      });

      // Trigger query build to generate Flux code with pivot
      if (onBuildQuery) {
        await onBuildQuery();
      }

      // Close the pivot tool
      setPivotError(null);
      onClose();
    } catch (error) {
      setPivotError(error instanceof Error ? error.message : "Failed to apply pivot configuration");
    } finally {
      setPivotLoading(false);
    }
  }

  return (
    <div
      className="relative"
      title={canRunPivot ? "Configure pivot" : "Select a bucket and measurement first"}
    >
      <div className={canRunPivot ? "inline-flex" : "inline-flex opacity-40"}>
        <ChipButton
          icon={<Table className="w-4 h-4" />}
          onClick={() => {
            if (!canRunPivot) return;
            onToggle();
          }}
        >
          Pivot
        </ChipButton>
      </div>

      <Popover open={open} onClose={onClose} anchorClass="left-0" panelClass="w-[520px]">
        <form className="flex flex-col gap-6 p-6" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4">
              <label
                htmlFor="pivot-row-keys"
                className="text-sm font-semibold text-slate-700 qb-text-label"
              >
                Row Keys
              </label>
              <Select
                inputId="pivot-row-keys"
                isMulti
                options={rowKeyOptions}
                value={pivotParams.rowKey.map((key) => ({value: key, label: key}))}
                onChange={(selected) => {
                  const selectedKeys = selected ? selected.map((option) => option.value) : [];
                  setPivotParams((prev) => ({...prev, rowKey: selectedKeys}));
                }}
                placeholder="Select Row Keys..."
                className="w-full"
                styles={{
                  control: (base, state) => ({
                    ...base,
                    minHeight: "40px",
                    borderColor: state.isFocused ? "#cbd5e1" : "#cbd5e1",
                    borderRadius: "0.5rem",
                    boxShadow: state.isFocused ? "0 0 0 1px #cbd5e1" : "none",
                    backgroundColor: "white",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    "&:hover": {
                      borderColor: "#94a3b8",
                    },
                  }),
                  input: (base) => ({
                    ...base,
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    color: "#475569",
                    fontWeight: 500,
                  }),
                  singleValue: (base) => ({
                    ...base,
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    color: "#475569",
                    fontWeight: 500,
                  }),
                  option: (base, state) => ({
                    ...base,
                    backgroundColor: state.isSelected
                      ? "#f1f5f9"
                      : state.isFocused
                        ? "#f8fafc"
                        : "white",
                    color: state.isSelected ? "#334155" : "#475569",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    fontWeight: state.isSelected ? 500 : 400,
                    "&:active": {
                      backgroundColor: "#f1f5f9",
                    },
                  }),
                  multiValue: (base, {index}) => ({
                    ...base,
                    backgroundColor: colors[index % colors.length],
                    borderRadius: "0.375rem",
                    padding: "2px 8px",
                    margin: "2px",
                    display: "flex",
                    alignItems: "center",
                    border: "1px solid #FCD34D",
                  }),
                  multiValueLabel: (base) => ({
                    ...base,
                    color: "#78350F",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontWeight: 500,
                    fontSize: "0.875rem",
                    padding: 0,
                  }),
                  multiValueRemove: (base) => ({
                    ...base,
                    color: "#92400E",
                    borderRadius: "0.25rem",
                    padding: "0 4px",
                    cursor: "pointer",
                    ":hover": {
                      background: "#FCD34D",
                      color: "#78350F",
                    },
                  }),
                  placeholder: (base) => ({
                    ...base,
                    color: "#94a3b8",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    fontWeight: 500,
                  }),
                }}
              />
            </div>

            <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4">
              <label
                htmlFor="pivot-column-keys"
                className="text-sm font-semibold text-slate-700 qb-text-label"
              >
                Column Keys
              </label>
              <Select
                inputId="pivot-column-keys"
                isMulti
                options={columnKeyOptions}
                value={pivotParams.columnKey.map((key) => ({value: key, label: key}))}
                onChange={(selected) => {
                  const selectedKeys = selected ? selected.map((option) => option.value) : [];
                  setPivotParams((prev) => ({...prev, columnKey: selectedKeys}));
                }}
                placeholder="Select Column Keys..."
                className="w-full"
                styles={{
                  control: (base, state) => ({
                    ...base,
                    minHeight: "40px",
                    borderColor: state.isFocused ? "#cbd5e1" : "#cbd5e1",
                    borderRadius: "0.5rem",
                    boxShadow: state.isFocused ? "0 0 0 1px #cbd5e1" : "none",
                    backgroundColor: "white",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    "&:hover": {
                      borderColor: "#94a3b8",
                    },
                  }),
                  input: (base) => ({
                    ...base,
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    color: "#475569",
                    fontWeight: 500,
                  }),
                  singleValue: (base) => ({
                    ...base,
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    color: "#475569",
                    fontWeight: 500,
                  }),
                  option: (base, state) => ({
                    ...base,
                    backgroundColor: state.isSelected
                      ? "#f1f5f9"
                      : state.isFocused
                        ? "#f8fafc"
                        : "white",
                    color: state.isSelected ? "#334155" : "#475569",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    fontWeight: state.isSelected ? 500 : 400,
                    "&:active": {
                      backgroundColor: "#f1f5f9",
                    },
                  }),
                  multiValue: (base, {index}) => ({
                    ...base,
                    backgroundColor: colors[index % colors.length],
                    borderRadius: "0.375rem",
                    padding: "2px 8px",
                    margin: "2px",
                    display: "flex",
                    alignItems: "center",
                    border: "1px solid #FCD34D",
                  }),
                  multiValueLabel: (base) => ({
                    ...base,
                    color: "#78350F",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontWeight: 500,
                    fontSize: "0.875rem",
                    padding: 0,
                  }),
                  multiValueRemove: (base) => ({
                    ...base,
                    color: "#92400E",
                    borderRadius: "0.25rem",
                    padding: "0 4px",
                    cursor: "pointer",
                    ":hover": {
                      background: "#FCD34D",
                      color: "#78350F",
                    },
                  }),
                  placeholder: (base) => ({
                    ...base,
                    color: "#94a3b8",
                    fontFamily:
                      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                    fontSize: "0.875rem",
                    fontWeight: 500,
                  }),
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4">
            <span className="text-sm font-semibold text-slate-700 qb-text-label">Value Key</span>
            <div className="w-full h-10 rounded-lg border border-slate-200 bg-slate-100 px-3 flex items-center text-sm text-slate-600 qb-text-label">
              _value
            </div>
          </div>

          {pivotError && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2">
              <p className="text-sm text-red-600">{pivotError}</p>
            </div>
          )}

          <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4 pt-2">
            <span />
            <button
              type="submit"
              className="justify-self-end inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
              disabled={pivotLoading}
            >
              <span className="font-medium text-amber-600 qb-button-text">
                {pivotLoading ? "Applying..." : "Apply Pivot"}
              </span>
            </button>
          </div>
        </form>
      </Popover>
    </div>
  );
}
