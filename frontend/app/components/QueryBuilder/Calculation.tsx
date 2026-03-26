// frontend/app/components/QueryBuilder/CalculationSelector.tsx
import React from "react";
import type {Calculation, CalculationFn, QueryState} from "./types";

const CALC_OPTIONS: Array<{fn: CalculationFn; label: string}> = [
  {fn: "mean", label: "Mean"},
  {fn: "sum", label: "Sum"},
  {fn: "min", label: "Min"},
  {fn: "max", label: "Max"},
  {fn: "count", label: "Count"},
  {fn: "difference", label: "Difference"},
];

export default function CalculationSelector({
  state,
  setState,
  onSelect,
}: {
  state: QueryState;
  setState: React.Dispatch<React.SetStateAction<QueryState>>;
  onSelect?: () => void;
}) {
  function setCalc(c: Calculation | undefined) {
    setState((s) => ({...s, calculation: c}));
    onSelect?.();
  }

  const current = state.calculation?.fn;

  return (
    <div className="p-4 w-[560px]">
      <div className="grid md:grid-cols-3 gap-3">
        {CALC_OPTIONS.map(({fn, label}) => {
          const isActive = current === fn;
          return (
            <button
              key={fn}
              className={`w-full text-left px-3 py-2 rounded border transition-colors text-sm qb-select ${
                isActive
                  ? "border-yellow-400 bg-yellow-50 text-yellow-700"
                  : "border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
              onClick={() => setCalc({fn})}
            >
              <span className="qb-button-text">{label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-end mt-4">
        <button
          type="button"
          className="text-sm text-amber-600 hover:text-amber-500 qb-button-text"
          onClick={() => {
            setCalc(undefined);
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
