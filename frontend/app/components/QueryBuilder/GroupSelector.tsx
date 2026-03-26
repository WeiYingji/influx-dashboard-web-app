import React, {useEffect, useMemo, useState} from "react";
import type {QueryState} from "./types";
import {listFields, type FieldInfo} from "./data";

type Props = {
  state: QueryState;
  setState: React.Dispatch<React.SetStateAction<QueryState>>;
};

const toArr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export default function GroupSelector({state, setState}: Props) {
  const [allFields, setAllFields] = useState<FieldInfo[]>([]);
  const [q, setQ] = useState("");

  // Fetch fields for current bucket + measurement
  useEffect(() => {
    if (!state.bucket || !state.measurement) {
      setAllFields([]);
      return;
    }
    listFields(state.bucket, state.measurement, state.time).then(setAllFields);
  }, [state.bucket, state.measurement, state.time]);

  // When bucket/measurement changes cause available fields allFields to change, automatically remove selected group fields that no longer exist
  useEffect(() => {
    setState((prev) => {
      const prevSel = toArr<string>(prev.groupBy);
      const fieldNames = allFields.map((f) => f.field);
      const pruned = prevSel.filter((k) => fieldNames.includes(k));
      // If no changes, return prev directly to avoid unnecessary re-render
      if (pruned.length === prevSel.length) return prev;
      return {...prev, groupBy: pruned};
    });
  }, [allFields, setState]);

  const selected = toArr<string>(state.groupBy);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return allFields;
    return allFields.filter((f) => f.field.toLowerCase().includes(t));
  }, [allFields, q]);

  const toggle = (key: string) => {
    if (!state.bucket || !state.measurement) return;
    setState((prev) => {
      const cur = toArr<string>(prev.groupBy);
      const s = new Set(cur);
      if (s.has(key)) {
        s.delete(key);
      } else {
        s.add(key);
      }
      return {...prev, groupBy: Array.from(s)};
    });
  };

  const removeOne = (key: string) => {
    setState((prev) => ({
      ...prev,
      groupBy: toArr<string>(prev.groupBy).filter((x) => x !== key),
    }));
  };

  const clearAll = () => {
    setState((prev) => ({...prev, groupBy: []}));
  };

  const disabledTip = !state.bucket || !state.measurement;

  return (
    <div className="w-full bg-white p-6 rounded-xl">
      {/* Selected chips + Clear */}
      <div className="flex items-center flex-wrap gap-3 mb-3">
        {selected.map((k) => (
          <Chip key={k} label={pretty(k)} onClose={() => removeOne(k)} />
        ))}
        <div className="flex-1" />
        {selected.length > 0 && (
          <button type="button" onClick={clearAll} className="text-sky-600 hover:underline">
            Clear
          </button>
        )}
      </div>

      {/* Search box */}
      <div className="relative mb-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={disabledTip ? "Pick a bucket & measurement first" : "Select Field to Group"}
          className="w-full h-11 rounded-xl border border-slate-300 bg-white px-10"
          disabled={disabledTip}
        />
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
      </div>

      {/* Field list */}
      <div
        className="max-h-[360px] overflow-auto rounded-xl border border-slate-200"
        style={{opacity: disabledTip ? 0.5 : 1}}
      >
        {disabledTip ? (
          <div className="p-5 text-slate-400">Pick a bucket & measurement first.</div>
        ) : (
          filtered.map((f) => {
            const checked = selected.includes(f.field);
            return (
              <label
                key={f.field}
                className={[
                  "flex items-center justify-between px-4 py-3 border-b border-slate-100 last:border-b-0 cursor-pointer rounded transition",
                  checked ? "bg-blue-50 font-semibold text-blue-700" : "hover:bg-blue-50",
                ].join(" ")}
                style={{userSelect: "none"}}
              >
                <div className="flex items-center gap-2">
                  <span className="text-rose-500">📍</span>
                  <span className="text-slate-800">{pretty(f.field)}</span>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(f.field)}
                  className="w-5 h-5 accent-blue-500 cursor-pointer"
                  onClick={(e) => e.stopPropagation()}
                />
              </label>
            );
          })
        )}
      </div>

      {/* Tip */}
      <div className="text-slate-400 mt-3 qb-text-label">
        Tip: you can select multiple fields to group by.
      </div>
    </div>
  );
}

/** Bubble Chip */
function Chip({label, onClose}: {label: string; onClose: () => void}) {
  return (
    <span className="inline-flex items-center gap-2 px-4 h-9 rounded-2xl bg-slate-100 text-slate-700">
      {label}
      <button
        type="button"
        onClick={onClose}
        className="w-6 h-6 rounded-full bg-slate-300/60 hover:bg-slate-400/80 text-white leading-none"
        title="Remove"
      >
        ×
      </button>
    </span>
  );
}

/** Convert key to human readable (capitalize first letter, _ -> space, etc.) */
function pretty(key: string) {
  return key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}
