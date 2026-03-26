import React, {useEffect, useRef, useState} from "react";
import {listBuckets} from "./data";
import type {QueryState} from "./types";

const COLORS = ["#7C5CFC", "#FF6B81", "#2EC5B6", "#FFC542"];

export default function BucketDropdown({
  state,
  setState,
}: {
  state: QueryState;
  setState: React.Dispatch<React.SetStateAction<QueryState>>;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    console.log("[BucketSelector] Loading buckets...");
    setLoading(true);
    listBuckets()
      .then((res) => {
        console.log("[BucketSelector] Received buckets:", res);
        setOptions(res ?? []);
        setLoading(false);
      })
      .catch((error) => {
        console.error("[BucketSelector] Error loading buckets:", error);
        setOptions([]);
        setLoading(false);
      });
  }, []);

  // Added: Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  function pick(bucket: string) {
    setState((s) => ({
      ...s,
      bucket,
      measurement: "",
      fields: [],
    }));
    setOpen(false);
  }

  return (
    <div className="relative inline-block" ref={rootRef}>
      {/* Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-[107px] h-[26px] rounded-[10px] border border-black inline-flex items-center justify-center gap-1"
        style={{background: "#FFF8DA"}}
      >
        <span className="text-[14px] leading-none font-medium" style={{color: "#0015FF"}}>
          {state.bucket ? state.bucket : "Bucket"}
        </span>

        {/* Toggle arrow direction based on open state */}
        {open ? (
          // Up arrow ▲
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
          // Down arrow ▼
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

      {/* Dropdown panel */}
      {open && (
        <div className="absolute left-0 top-[30px] z-50 w-[251px] h-[192px] rounded-[4px] bg-white border border-slate-200 shadow-xl py-2 overflow-y-auto">
          {loading ? (
            <div className="px-3 py-3 text-slate-500 text-center">Loading buckets...</div>
          ) : options.length === 0 ? (
            <div className="px-3 py-3 text-slate-500 text-center">No buckets found</div>
          ) : (
            options.map((b, i) => {
              const active = state.bucket === b;
              const bg = COLORS[i % COLORS.length];
              return (
                <button
                  key={b}
                  onClick={() => pick(b)}
                  className={[
                    "w-full flex items-center justify-between px-3 py-3 rounded-md transition",
                    active ? "bg-slate-50" : "hover:bg-slate-50",
                  ].join(" ")}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white font-bold"
                      style={{backgroundColor: bg}}
                    >
                      B
                    </span>
                    <span className="text-slate-800 text-base">{b}</span>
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
            })
          )}
        </div>
      )}
    </div>
  );
}
