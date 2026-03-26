import React, {useEffect, useRef, useState} from "react";
import {listMeasurements} from "./data";
import type {QueryState} from "./types";

const COLORS = ["#7C5CFC", "#FF6B81", "#2EC5B6", "#FFC542"];

// Only responsible for rendering dropdown panel, not the measurement button
export default function MeasurementDropdown({
  state,
  setState,
  open,
  setOpen,
  anchorRef,
}: {
  state: QueryState;
  setState: React.Dispatch<React.SetStateAction<QueryState>>;
  open: boolean;
  setOpen: (v: boolean) => void;
  anchorRef?: React.RefObject<HTMLElement>;
}) {
  const [options, setOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Load measurement list
  useEffect(() => {
    if (!state.bucket) {
      setOptions([]);
      return;
    }
    setLoading(true);
    listMeasurements(state.bucket)
      .then((res) => setOptions(res ?? []))
      .finally(() => setLoading(false));
  }, [state.bucket]);

  // Close on Esc
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  // Close on outside click
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!open) return;
      // Check anchorRef and rootRef
      const target = e.target as Node;
      if (
        (rootRef.current && rootRef.current.contains(target)) ||
        (anchorRef && anchorRef.current && anchorRef.current.contains(target))
      ) {
        return;
      }
      setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, setOpen, anchorRef]);

  function pick(m: string) {
    setState((s) => ({
      ...s,
      measurement: m,
      fields: [],
    }));
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      ref={rootRef}
      className="absolute left-0 z-50 bg-white border border-slate-200 shadow-xl overflow-y-auto"
      style={{
        top: 30,
        width: 251,
        height: 192,
        borderRadius: 4,
        paddingTop: 8,
        paddingBottom: 8,
        fontFamily: '"Poppins", sans-serif',
      }}
      role="listbox"
      aria-label="Select measurement"
    >
      {!state.bucket && <div className="px-3 py-2 text-sm text-slate-500">Pick a bucket first</div>}
      {state.bucket && (
        <>
          {loading && <div className="px-3 py-2 text-sm text-slate-500">Loading…</div>}
          {!loading && options.length === 0 && (
            <div className="px-3 py-2 text-sm text-slate-500">No measurements found.</div>
          )}
          {!loading &&
            options.map((m, i) => {
              const active = state.measurement === m;
              const bg = COLORS[i % COLORS.length];
              return (
                <button
                  key={m}
                  onClick={() => pick(m)}
                  className={[
                    "w-full flex items-center justify-between px-3 py-3 rounded-md transition text-left",
                    active ? "bg-slate-50" : "hover:bg-slate-50",
                  ].join(" ")}
                  role="option"
                  aria-selected={active}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white font-bold"
                      style={{backgroundColor: bg}}
                    >
                      M
                    </span>
                    <span
                      className="leading-none font-medium"
                      style={{color: "#0015FF", fontSize: "14px"}}
                    >
                      {m}
                    </span>
                  </div>
                  {active && (
                    <svg
                      className="w-5 h-5 text-slate-500"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 010 1.42l-7.01 7.01a1 1 0 01-1.42 0L3.296 8.74a1 1 0 011.416-1.414l3.148 3.147 6.303-6.303a1 1 0 011.54.12z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </button>
              );
            })}
        </>
      )}
    </div>
  );
}
