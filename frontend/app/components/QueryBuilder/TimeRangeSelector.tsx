// frontend/app/components/QueryBuilder/TimeRangeSelector.tsx
import React, {useState, useEffect} from "react";
import type {QueryState, TimeRange} from "./types";

const REL = ["-30m", "-1h", "-12h", "-2d", "-7d", "-30d", "-90d", "-6mo"] as const;

type Props = {
  state: QueryState;
  setState: React.Dispatch<React.SetStateAction<QueryState>>;
  /** Notify external to close popover after selection */
  onDone?: () => void;
};

type PickerInput = HTMLInputElement & {showPicker?: () => void};

const triggerNativePicker = (input: HTMLInputElement) => {
  (input as PickerInput).showPicker?.();
};

function labelOf(r: (typeof REL)[number]) {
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

export default function TimeRangeSelector({state, setState, onDone}: Props) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Initialize from existing absolute time values
  useEffect(() => {
    if (state.time.kind === "absolute") {
      setFrom(state.time.from || "");
      setTo(state.time.to || "");
    } else {
      // Clear when switching to relative
      setFrom("");
      setTo("");
    }
  }, [state.time]);

  function onFromChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setFrom(v);
  }

  function onToChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setTo(v);
  }

  function setRelative(r: (typeof REL)[number]) {
    setState((s) => ({...s, time: {kind: "relative", value: r}}));
    onDone?.(); // Auto close after selecting relative time
  }

  function applyAbsolute() {
    if (!from || !to) return;

    console.log("[TimeRangeSelector] Applying absolute time:", {from, to});

    const tr: TimeRange = {kind: "absolute", from, to};
    setState((s) => ({...s, time: tr}));
    onDone?.(); // Auto close after applying absolute time
  }

  return (
    <div
      data-time-selector
      className="bg-white p-4 md:p-5 md:w-[500px] w-[calc(100vw-32px)] max-w-[95vw] max-h-[70vh] overflow-y-auto"
      onMouseDownCapture={(e) => e.stopPropagation()}
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      <div className="text-base font-semibold mb-3 qb-select">Time range</div>

      <div className="grid grid-cols-1 md:grid-cols-[1.5fr_2fr] gap-4">
        {/* Relative */}
        <div className="rounded-xl border p-3">
          <div className="font-semibold mb-2 qb-select">Relative</div>
          <ul>
            {REL.map((r) => (
              <li key={r}>
                <button
                  className={`w-full text-left px-3 py-2 rounded qb-select ${
                    state.time.kind === "relative" && state.time.value === r
                      ? "bg-blue-50"
                      : "hover:bg-gray-50"
                  }`}
                  onClick={() => setRelative(r)}
                >
                  {labelOf(r)}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Absolute */}
        <div className="rounded-xl border p-3">
          <div className="font-semibold mb-2 qb-select">Absolute time range</div>

          <label className="block mb-2 text-sm qb-select">From</label>
          <input
            id="from-datetime-input"
            type="datetime-local"
            className="border rounded px-2 py-2 mb-3 w-full qb-select text-gray-600"
            value={from}
            onChange={onFromChange}
            onFocus={(e) => triggerNativePicker(e.currentTarget)}
            autoComplete="off"
            step="60"
          />

          <label className="block mb-2 text-sm qb-select">To</label>
          <input
            id="to-datetime-input"
            type="datetime-local"
            className="border rounded px-2 py-2 mb-3 w-full qb-select text-gray-600"
            value={to}
            onChange={onToChange}
            onFocus={(e) => triggerNativePicker(e.currentTarget)}
            autoComplete="off"
            step="60"
          />

          <button className="px-3 py-2 bg-amber-300 rounded qb-select" onClick={applyAbsolute}>
            Apply time range
          </button>
        </div>
      </div>
    </div>
  );
}
