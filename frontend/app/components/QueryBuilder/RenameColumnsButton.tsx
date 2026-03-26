import {ArrowRight, Check, ChevronDown, X} from "lucide-react";
import React, {useEffect, useRef, useState} from "react";
import {listRenameableColumns} from "./data";
import type {PivotConfig, TimeRange} from "./types";

type RenameRule = {oldColumn: string; newColumn: string};

type RenameColumnsButtonProps = {
  onRename: (columns: Record<string, string>) => void;
  frameless?: boolean;
  initialColumns?: Record<string, string> | undefined;
  bucket: string;
  measurement: string;
  timeRange: TimeRange;
  pivot?: PivotConfig;
};

const INVALID_COLUMN_ERROR = 'Column names cannot contain spaces or special symbols like "{ }".';

type WhiteSelectOption = {
  value: string;
  label?: React.ReactNode;
  disabled?: boolean;
};

type WhiteSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: WhiteSelectOption[];
  placeholder?: string;
  wrapperClassName?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
  disabled?: boolean;
};

function WhiteSelect({
  value,
  onChange,
  options,
  placeholder,
  wrapperClassName = "",
  buttonClassName = "",
  dropdownClassName = "",
  disabled = false,
}: WhiteSelectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayText =
    selectedOption?.label ?? selectedOption?.value ?? (value ? value : (placeholder ?? ""));
  const showPlaceholder = !value || selectedOption?.disabled;

  return (
    <div ref={ref} className={["relative min-w-0", wrapperClassName].filter(Boolean).join(" ")}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={[
          "w-full min-w-0 flex items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-sm text-left qb-select transition-colors",
          disabled ? "cursor-not-allowed opacity-60" : "hover:border-slate-400",
          showPlaceholder ? "text-slate-400" : "text-slate-700",
          buttonClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="truncate">{displayText}</span>
        <ChevronDown className="ml-2 h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div
          className={[
            "absolute left-0 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg z-50",
            "max-h-60 overflow-y-auto py-1",
            dropdownClassName,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            const isDisabled = opt.disabled;

            return (
              <button
                key={opt.value || opt.label?.toString()}
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  if (isDisabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={[
                  "flex w-full items-center justify-between px-3 py-2 text-left text-sm qb-select",
                  isDisabled
                    ? "cursor-not-allowed text-slate-300"
                    : "text-slate-700 hover:bg-slate-100",
                  isSelected ? "bg-slate-50 text-slate-900" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className="truncate">{opt.label ?? opt.value}</span>
                {isSelected && <Check className="ml-2 h-4 w-4 text-amber-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const RenameColumnsButton: React.FC<RenameColumnsButtonProps> = ({
  onRename,
  initialColumns,
  bucket,
  measurement,
  timeRange,
  pivot,
  frameless = false,
}) => {
  const toRules = (columns?: Record<string, string>) =>
    columns
      ? Object.entries(columns).map(([oldColumn, newColumn]) => ({oldColumn, newColumn}))
      : [];

  const [renameRules, setRenameRules] = useState<RenameRule[]>(() => toRules(initialColumns));
  const [error, setError] = useState("");
  const [baseColumns, setBaseColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setRenameRules(toRules(initialColumns));
  }, [initialColumns]);

  // Fetch available columns from API
  useEffect(() => {
    let cancelled = false;

    if (!bucket || !measurement) {
      setBaseColumns([]);
      return;
    }

    setLoading(true);
    listRenameableColumns(bucket, measurement, timeRange, pivot)
      .then((columns) => {
        if (!cancelled) {
          // Also include any columns from initialColumns that might not be in the API response
          const allColumns = [...columns, ...(initialColumns ? Object.keys(initialColumns) : [])];
          setBaseColumns(Array.from(new Set(allColumns)));
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          // Error fetching renameable columns
          setError("Failed to load available columns");
          setLoading(false);
          if (err) {
            // Suppress error to avoid console warning
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bucket, measurement, timeRange, pivot, initialColumns]);

  const buildColumnsFromRules = (rules: RenameRule[]) =>
    rules.reduce(
      (acc, rule) => {
        if (rule.oldColumn && rule.newColumn && !/[\s"{}]/.test(rule.newColumn)) {
          acc[rule.oldColumn] = rule.newColumn;
        }
        return acc;
      },
      {} as Record<string, string>,
    );
  const columnsAreEqual = (a: Record<string, string>, b: Record<string, string>) => {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((key) => a[key] === b[key]);
  };

  const getAvailableColumnsForRule = (ruleIndex: number) => {
    const usedByOthers = new Set(
      renameRules
        .map((rule, idx) => (idx === ruleIndex ? null : rule.oldColumn?.trim()))
        .filter((value): value is string => Boolean(value)),
    );

    return baseColumns.filter((column) => {
      if (renameRules[ruleIndex]?.oldColumn === column) {
        return true;
      }
      return !usedByOthers.has(column);
    });
  };

  const addRenameRule = () => {
    if (renameRules.length >= 20) {
      setError("You can only add up to 20 rename rules.");
      return;
    }
    setError("");
    setRenameRules([...renameRules, {oldColumn: "", newColumn: ""}]);
  };

  const updateRenameRule = (index: number, field: "oldColumn" | "newColumn", value: string) => {
    const prevColumns = buildColumnsFromRules(renameRules);
    const updated = [...renameRules];
    updated[index][field] = value;
    setRenameRules(updated);

    const hasInvalidRule = updated.some((rule) => rule.newColumn && /[\s"{}]/.test(rule.newColumn));

    setError(hasInvalidRule ? INVALID_COLUMN_ERROR : "");
    const columns = buildColumnsFromRules(updated);
    if (!columnsAreEqual(columns, prevColumns)) {
      onRename(columns);
    }
  };

  const removeRenameRule = (index: number) => {
    const prevColumns = buildColumnsFromRules(renameRules);
    const updated = renameRules.filter((_, i) => i !== index);
    setRenameRules(updated);

    const hasInvalidRule = updated.some((rule) => rule.newColumn && /[\s"{}]/.test(rule.newColumn));
    setError(hasInvalidRule ? INVALID_COLUMN_ERROR : "");
    const columns = buildColumnsFromRules(updated);
    if (!columnsAreEqual(columns, prevColumns)) {
      onRename(columns);
    }
  };

  const containerClass = frameless
    ? "space-y-4"
    : "w-[650px] max-w-full rounded-2xl bg-white border border-slate-200 p-6 space-y-4";

  return (
    <div className={containerClass}>
      {/* Loading state */}
      {loading && <p className="text-slate-500 text-sm">Loading available columns...</p>}

      {/* Error message */}
      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Rename rules list */}
      <div className="divide-y divide-slate-100">
        {renameRules.map((rule, i) => (
          <div
            key={i}
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] gap-3 items-center py-2"
          >
            <WhiteSelect
              value={rule.oldColumn}
              onChange={(val) => updateRenameRule(i, "oldColumn", val)}
              options={[
                {value: "", label: "Select old column", disabled: true},
                ...getAvailableColumnsForRule(i).map((column) => ({
                  value: column,
                  label: column,
                })),
              ]}
              placeholder="Select old column"
              wrapperClassName="w-full"
              buttonClassName="h-10 px-3 text-gray-600"
              dropdownClassName="text-sm"
            />
            <ArrowRight className="text-slate-400 justify-self-center" />
            <input
              type="text"
              placeholder="New Column"
              value={rule.newColumn}
              onChange={(e) => updateRenameRule(i, "newColumn", e.target.value)}
              className="border border-slate-300 bg-white text-gray-600 text-sm rounded-lg h-10 px-3 w-full min-w-0 qb-select"
            />
            <button
              onClick={() => removeRenameRule(i)}
              className="text-slate-400 hover:text-red-600 justify-self-end"
              aria-label="Remove rename rule"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Footer actions: Add rename rule */}
      <div className="flex items-center pt-4">
        <button
          onClick={addRenameRule}
          className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-300 hover:bg-slate-50"
        >
          <span className="text-lg leading-none">＋</span>
          <span className="font-medium text-amber-600 qb-button-text">Add rename rule</span>
        </button>
      </div>
    </div>
  );
};

export default RenameColumnsButton;
