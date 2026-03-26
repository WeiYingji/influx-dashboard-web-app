import React, {useEffect, useMemo, useRef, useState} from "react";
import type {LogicalOperator, QueryState, TagGroup, TagClause} from "./types";
import {listTags, listTagValues, listFields, type FieldInfo} from "./data";
import {Check, ChevronDown} from "lucide-react";

// Use the imported types instead of defining our own
export type TagFilterClause = TagClause;
export type TagFilterGroup = TagGroup;

type Props = {state: QueryState; setState: React.Dispatch<React.SetStateAction<QueryState>>};

// Remove hardcoded OPS array - will use operators from fields API
// Tags in InfluxDB are typically strings, so we'll default to string operators

const uid = (p = "id") => `${p}-${Math.random().toString(36).slice(2, 8)}`;
const toArr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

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

/** Normalize prev.tags to array, avoiding undefined */
function getPrevGroups(prev: QueryState): TagFilterGroup[] {
  return toArr<TagFilterGroup>(prev.tags);
}

export default function TagSelector({state, setState}: Props) {
  const [allTags, setAllTags] = useState<string[]>([]);
  const [allFields, setAllFields] = useState<FieldInfo[]>([]); // Store fields with operators
  const [tagValues, setTagValues] = useState<Record<string, string[]>>({});
  const [showSuggestions, setShowSuggestions] = useState<Record<string, boolean>>({});
  const [filteredSuggestions, setFilteredSuggestions] = useState<Record<string, string[]>>({});
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [orderCounter, setOrderCounter] = useState<number>(0);
  const logicOptions = useMemo<Array<{value: LogicalOperator; label: string}>>(
    () => [
      {value: "AND", label: "And"},
      {value: "OR", label: "Or"},
    ],
    [],
  );

  useEffect(() => {
    if (!state.bucket || !state.measurement) {
      setAllTags([]);
      setAllFields([]);
      return;
    }
    listTags(state.bucket, state.measurement, state.time).then(setAllTags);
    // Also fetch fields to get operators information
    listFields(state.bucket, state.measurement, state.time).then(setAllFields);
  }, [state.bucket, state.measurement, state.time]);

  // Debug: log state.tags changes
  useEffect(() => {
    console.log("[TagSelector] state.tags changed:", {
      tags: state.tags,
      length: state.tags?.length || 0,
      isEmpty: !state.tags || state.tags.length === 0,
      hasValidFilters:
        state.tags &&
        state.tags.some((group) => group.rows && group.rows.some((row) => row.field && row.value)),
    });
  }, [state.tags]);

  const groups = useMemo<TagFilterGroup[]>(() => toArr<TagFilterGroup>(state.tags), [state.tags]);

  const addGroup = (parentId?: string) => {
    setState((prev) => {
      const prevGroups = getPrevGroups(prev);

      if (!parentId) {
        // Add to root level - inherit logic from existing groups
        let inheritedLogic: LogicalOperator = "AND";
        if (prevGroups.length >= 2) {
          // If there are already 2+ groups, inherit from the second group's logic
          inheritedLogic = prevGroups[1].logic;
        } else if (prevGroups.length >= 1) {
          // If there's only 1 group, inherit from the first group's logic
          inheritedLogic = prevGroups[0].logic;
        }

        const newGroup: TagFilterGroup = {
          id: uid("group"),
          logic: inheritedLogic,
          internalLogic: "AND", // Default internal logic
          rows: [],
          groups: [],
          isFilterGroup: true, // Mark as filter group
        };
        const next = [...prevGroups, newGroup];
        return {...prev, tags: next};
      } else {
        // Add to specific parent group
        const newOrder = orderCounter + 1;
        setOrderCounter(newOrder);
        const newGroup: TagFilterGroup = {
          id: uid("group"),
          logic: "AND",
          internalLogic: "AND", // Default internal logic
          rows: [],
          groups: [],
          isFilterGroup: true, // Mark as filter group
          order: newOrder,
        };

        const updateGroupRecursive = (groups: TagFilterGroup[]): TagFilterGroup[] => {
          return groups.map((g) => {
            if (g.id === parentId) {
              return {...g, groups: [...(g.groups || []), newGroup]};
            } else if (g.groups) {
              return {...g, groups: updateGroupRecursive(g.groups)};
            }
            return g;
          });
        };
        const next = updateGroupRecursive(prevGroups);
        return {...prev, tags: next};
      }
    });
  };

  const addClause = (gid: string) => {
    const newOrder = orderCounter + 1;
    setOrderCounter(newOrder);

    setState((prev) => {
      const prevGroups = getPrevGroups(prev);

      const addClauseRecursive = (groups: TagFilterGroup[]): TagFilterGroup[] => {
        return groups.map((g) => {
          if (g.id === gid) {
            return {
              ...g,
              rows: [
                ...g.rows,
                {id: uid("clause"), field: "", op: "==", value: "", order: newOrder},
              ],
            };
          } else if (g.groups) {
            return {...g, groups: addClauseRecursive(g.groups)};
          }
          return g;
        });
      };

      const next = addClauseRecursive(prevGroups);
      return {...prev, tags: next};
    });
  };

  const removeGroup = (gid: string) => {
    setState((prev) => {
      const prevGroups = getPrevGroups(prev);

      const removeGroupRecursive = (groups: TagFilterGroup[]): TagFilterGroup[] => {
        return groups
          .filter((g) => g.id !== gid)
          .map((g) => ({
            ...g,
            groups: g.groups ? removeGroupRecursive(g.groups) : undefined,
          }));
      };

      const next = removeGroupRecursive(prevGroups);
      return {...prev, tags: next};
    });
  };

  const removeClause = (gid: string, cid: string) => {
    setState((prev) => {
      const prevGroups = getPrevGroups(prev);

      const removeClauseRecursive = (groups: TagFilterGroup[]): TagFilterGroup[] => {
        return groups.map((g) => {
          if (g.id === gid) {
            return {
              ...g,
              rows: g.rows.filter((c) => c.id !== cid),
            };
          } else if (g.groups) {
            return {...g, groups: removeClauseRecursive(g.groups)};
          }
          return g;
        });
      };

      const next = removeClauseRecursive(prevGroups);
      return {...prev, tags: next};
    });
  };

  const updateClause = (gid: string, cid: string, patch: Partial<TagFilterClause>) => {
    setState((prev) => {
      const prevGroups = getPrevGroups(prev);

      const updateClauseRecursive = (groups: TagFilterGroup[]): TagFilterGroup[] => {
        return groups.map((g) => {
          if (g.id === gid) {
            return {
              ...g,
              rows: g.rows.map((c) => (c.id === cid ? {...c, ...patch} : c)),
            };
          } else if (g.groups) {
            return {...g, groups: updateClauseRecursive(g.groups)};
          }
          return g;
        });
      };

      const next = updateClauseRecursive(prevGroups);
      return {...prev, tags: next};
    });
  };

  // Load tag values when field changes
  const handleTagChange = async (gid: string, cid: string, field: string) => {
    updateClause(gid, cid, {field, value: ""}); // Clear value when field changes

    if (field && state.bucket && state.measurement) {
      try {
        const values = await listTagValues(state.bucket, state.measurement, field, state.time);
        setTagValues((prev) => ({...prev, [cid]: values}));
      } catch (error) {
        console.error("Error loading tag values:", error);
        setTagValues((prev) => ({...prev, [cid]: []}));
      }
    }
  };

  // Handle value input change with filtering
  const handleValueChange = (cid: string, value: string) => {
    const suggestions = tagValues[cid] || [];
    const filtered = suggestions.filter((s) => s.toLowerCase().includes(value.toLowerCase()));
    setFilteredSuggestions((prev) => ({...prev, [cid]: filtered}));
    setShowSuggestions((prev) => ({...prev, [cid]: value.length > 0 && filtered.length > 0}));
  };

  // Select suggestion
  const selectSuggestion = (gid: string, cid: string, value: string) => {
    updateClause(gid, cid, {value});
    setShowSuggestions((prev) => ({...prev, [cid]: false}));
  };

  // Hide suggestions when clicking outside
  const hideSuggestions = (cid: string) => {
    setTimeout(() => {
      setShowSuggestions((prev) => ({...prev, [cid]: false}));
    }, 200);
  };

  // Get background color based on nesting level
  const getGroupBgColor = (level: number) => {
    const colors = [
      "bg-slate-50", // Level 0
      "bg-slate-100", // Level 1
      "bg-slate-150", // Level 2
      "bg-slate-200", // Level 3
    ];
    return colors[Math.min(level, colors.length - 1)];
  };

  // Recursive component for rendering groups
  const renderGroup = (
    group: TagFilterGroup,
    groupIdx: number,
    level: number = 0,
    parentGroupLogic?: LogicalOperator,
  ) => {
    const bgColor = getGroupBgColor(level);
    const hasSubGroups = group.groups && group.groups.length > 0;
    const hasFilters = group.rows && group.rows.length > 0;
    // Check if this is a simple filter group (only has filters, no sub groups, and has filters)
    const isSimpleFilterGroup = !hasSubGroups && hasFilters && !group.isFilterGroup;
    // Check if this is a filter group (created by "Add filter group")
    const isFilterGroup = group.isFilterGroup;

    // If this is a nested group, inherit parent's logic for inter-group relationships
    // For simple filter groups at root level, render without wrapper
    if (level === 0 && isSimpleFilterGroup) {
      return (
        <div key={group.id} className="space-y-3">
          {group.rows.map((c, idx) => (
            <div
              key={c.id}
              className="grid grid-cols-[100px_1fr_1fr_1fr_auto] gap-3 items-center bg-white rounded-lg p-3 border border-slate-200"
            >
              {/* where / logic selector */}
              <div>
                {idx === 0 && groupIdx === 0 ? (
                  // First filter of first group always shows "Where"
                  <div className="text-slate-500 font-semibold qb-text-label">Where</div>
                ) : idx === 0 && groupIdx === 1 ? (
                  // First filter of second group - can choose logic and affects all top-level items
                  <WhiteSelect
                    value={group.logic}
                    onChange={(val) =>
                      setState((prev) => {
                        const prevGroups = getPrevGroups(prev);
                        const newLogic = val as LogicalOperator;

                        // Update all top-level groups from index 1 onwards to have the same logic
                        const next = prevGroups.map((g, idx) =>
                          idx >= 1 ? {...g, logic: newLogic} : g,
                        );
                        return {...prev, tags: next};
                      })
                    }
                    options={logicOptions}
                    wrapperClassName="w-full"
                    buttonClassName="h-8 px-2"
                    dropdownClassName="text-sm"
                  />
                ) : idx === 0 && groupIdx > 1 ? (
                  // First filter of subsequent groups shows the inter-group logic (read-only)
                  <div className="w-full h-8 rounded-lg border border-slate-200 bg-slate-100 px-2 text-sm flex items-center text-slate-600 qb-text-label">
                    {group.logic === "AND" ? "And" : "Or"}
                  </div>
                ) : idx === 1 && groupIdx === 0 ? (
                  // Second filter in first group - this is special: it sets both internal logic and affects inter-group logic
                  <WhiteSelect
                    value={group.internalLogic || group.logic || "AND"}
                    onChange={(val) =>
                      setState((prev) => {
                        const prevGroups = getPrevGroups(prev);
                        const newLogic = val as LogicalOperator;

                        // For first group's second filter: update internal logic of first group and inter-group logic for all groups
                        const next = prevGroups.map((g, idx) =>
                          idx >= 1
                            ? {...g, logic: newLogic}
                            : idx === 0
                              ? {...g, logic: newLogic, internalLogic: newLogic}
                              : g,
                        );
                        return {...prev, tags: next};
                      })
                    }
                    options={logicOptions}
                    wrapperClassName="w-full"
                    buttonClassName="h-8 px-2"
                    dropdownClassName="text-sm"
                  />
                ) : idx === 1 && groupIdx > 0 ? (
                  // Second filter in other simple filter groups - can choose internal logic for this group only
                  <WhiteSelect
                    value={group.internalLogic || "AND"}
                    onChange={(val) =>
                      setState((prev) => {
                        const prevGroups = getPrevGroups(prev);
                        const newInternalLogic = val as LogicalOperator;

                        // Update only the internal logic of this specific group, keep inter-group logic unchanged
                        const next = prevGroups.map((g, idx) =>
                          idx === groupIdx ? {...g, internalLogic: newInternalLogic} : g,
                        );
                        return {...prev, tags: next};
                      })
                    }
                    options={logicOptions}
                    wrapperClassName="w-full"
                    buttonClassName="h-8 px-2"
                    dropdownClassName="text-sm"
                  />
                ) : (
                  // Other filters show read-only internal logic
                  <div className="w-full h-8 rounded-lg border border-slate-200 bg-slate-100 px-2 text-sm flex items-center text-slate-600 qb-text-label">
                    {(group.internalLogic || "AND") === "AND" ? "And" : "Or"}
                  </div>
                )}
              </div>

              {/* tag */}
              <div>
                <WhiteSelect
                  value={c.field}
                  onChange={(val) => handleTagChange(group.id, c.id, val)}
                  options={[
                    {value: "", label: "Select tag"},
                    ...allTags.map((tag) => ({
                      value: tag,
                      label: tag,
                    })),
                  ]}
                  wrapperClassName="w-full"
                  buttonClassName="h-10 px-3"
                  dropdownClassName="text-sm"
                />
              </div>

              {/* operator */}
              <div>
                <WhiteSelect
                  value={c.op}
                  onChange={(val) =>
                    updateClause(group.id, c.id, {op: val as TagFilterClause["op"]})
                  }
                  options={(() => {
                    const selectedField = allFields.find((f) => f.field === c.field);
                    const operators = selectedField?.operators || ["==", "!=", "=~", "!~"];
                    return operators.map((op) => ({value: op, label: op}));
                  })()}
                  wrapperClassName="w-full"
                  buttonClassName="h-10 px-3"
                  dropdownClassName="text-sm"
                />
              </div>

              {/* value */}
              <div className="relative">
                <input
                  value={c.value}
                  onChange={(e) => {
                    updateClause(group.id, c.id, {value: e.target.value});
                    handleValueChange(c.id, e.target.value);
                  }}
                  onFocus={() => {
                    if (tagValues[c.id]?.length > 0) {
                      const filtered = tagValues[c.id].filter((s) =>
                        s.toLowerCase().includes(c.value.toLowerCase()),
                      );
                      setFilteredSuggestions((prev) => ({...prev, [c.id]: filtered}));
                      setShowSuggestions((prev) => ({...prev, [c.id]: filtered.length > 0}));
                    }
                  }}
                  onBlur={() => hideSuggestions(c.id)}
                  placeholder={c.op === "in" ? "v1, v2, v3" : "value"}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                />

                {/* Suggestions dropdown */}
                {showSuggestions[c.id] && filteredSuggestions[c.id]?.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {filteredSuggestions[c.id].map((suggestion, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectSuggestion(group.id, c.id, suggestion)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-100 first:rounded-t-lg last:rounded-b-lg text-sm"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* remove */}
              <div className="text-right">
                <button
                  onClick={() => {
                    // If it's a simple filter group and only has one filter, remove the entire group
                    if (group.rows.length === 1) {
                      removeGroup(group.id);
                    } else {
                      removeClause(group.id, c.id);
                    }
                  }}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                >
                  ×
                </button>
              </div>
            </div>
          ))}

          {/* Add filter button for simple filter groups with multiple filters */}
          {group.rows.length > 1 && (
            <div className="mt-3">
              <button
                onClick={() => addClause(group.id)}
                className="inline-flex items-center gap-2 px-3 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm"
              >
                <span>＋</span>
                <span className="qb-button-text">Add filter</span>
              </button>
            </div>
          )}
        </div>
      );
    }

    // For filter groups or nested groups, render with wrapper
    return (
      <div key={group.id} className={`rounded-xl border border-slate-200 ${bgColor} p-4`}>
        {/* Group header - show for groups with sub groups OR filter groups */}
        {(hasSubGroups || isFilterGroup) && (
          <div className="flex items-center justify-between mb-4">
            {/* Show logic selector or read-only logic based on position */}
            {groupIdx === 0 ? (
              // First element in any group (root or nested) always shows "Where"
              <div className="h-10 rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-medium flex items-center text-slate-600 qb-text-label">
                Where
              </div>
            ) : groupIdx === 1 ? (
              // Second element can choose logic - affects all same-level elements
              <WhiteSelect
                value={level === 0 ? group.logic : parentGroupLogic || "AND"}
                onChange={(val) =>
                  setState((prev) => {
                    const prevGroups = getPrevGroups(prev);
                    const newLogic = val as LogicalOperator;

                    if (level === 0) {
                      // Update all top-level groups from index 1 onwards to have the same logic
                      const next = prevGroups.map((g, idx) =>
                        idx >= 1 ? {...g, logic: newLogic} : g,
                      );
                      return {...prev, tags: next};
                    } else {
                      // Update parent's internal logic which affects all same-level nested elements
                      const updateParentInternalLogic = (
                        groups: TagFilterGroup[],
                        targetLevel: number,
                        currentLevel: number = 0,
                      ): TagFilterGroup[] => {
                        if (currentLevel === targetLevel - 1) {
                          // We're at the parent level, update internal logic
                          return groups.map((g) => ({
                            ...g,
                            internalLogic: newLogic,
                          }));
                        } else if (currentLevel < targetLevel - 1) {
                          // Go deeper
                          return groups.map((g) => ({
                            ...g,
                            groups: g.groups
                              ? updateParentInternalLogic(g.groups, targetLevel, currentLevel + 1)
                              : undefined,
                          }));
                        }
                        return groups;
                      };

                      const next = updateParentInternalLogic(prevGroups, level);
                      return {...prev, tags: next};
                    }
                  })
                }
                options={logicOptions}
                wrapperClassName="w-28"
                buttonClassName="h-10 px-3 font-medium"
                dropdownClassName="text-sm"
              />
            ) : (
              // Other elements show read-only logic
              <div className="h-10 rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-medium flex items-center text-slate-600 qb-text-label">
                {level > 0
                  ? parentGroupLogic === "AND"
                    ? "And"
                    : "Or"
                  : group.logic === "AND"
                    ? "And"
                    : "Or"}
              </div>
            )}

            {/* Add button with dropdown - show for groups with sub groups OR filter groups */}
            <div className="relative ml-auto">
              <button
                onClick={() => setOpenDropdown(openDropdown === group.id ? null : group.id)}
                className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-lg"
              >
                ＋
              </button>

              {/* Dropdown menu */}
              {openDropdown === group.id && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-lg shadow-lg z-50">
                  <button
                    onClick={() => {
                      addClause(group.id);
                      setOpenDropdown(null);
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-slate-50 rounded-t-lg flex items-center gap-2"
                  >
                    <span>＋</span>
                    <span className="qb-button-text">Add filter</span>
                  </button>
                  <button
                    onClick={() => {
                      addGroup(group.id);
                      setOpenDropdown(null);
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-slate-50 rounded-b-lg flex items-center gap-2"
                  >
                    <span>＋</span>
                    <span className="qb-button-text">Add filter group</span>
                  </button>
                </div>
              )}
            </div>

            {/* Delete group button */}
            <button
              onClick={() => removeGroup(group.id)}
              className="w-10 h-10 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center ml-2"
            >
              ×
            </button>
          </div>
        )}

        {/* Mixed filters and groups - render in order */}
        <div className="space-y-3">
          {(() => {
            // Create a mixed array of filters and groups with their orders
            const mixedItems: Array<
              | {type: "filter"; item: TagFilterClause; originalIndex: number}
              | {type: "group"; item: TagFilterGroup; originalIndex: number}
            > = [
              ...group.rows.map((row, idx) => ({
                type: "filter" as const,
                item: row,
                originalIndex: idx,
              })),
              ...(group.groups || []).map((subGroup, idx) => ({
                type: "group" as const,
                item: subGroup,
                originalIndex: idx,
              })),
            ];

            // Sort by order (if available) or fallback to type-based ordering
            mixedItems.sort((a, b) => {
              const aOrder = a.item.order || 0;
              const bOrder = b.item.order || 0;
              if (aOrder !== bOrder) return aOrder - bOrder;
              // If orders are the same, maintain original type-based order (filters first, then groups)
              if (a.type === "filter" && b.type === "group") return -1;
              if (a.type === "group" && b.type === "filter") return 1;
              return a.originalIndex - b.originalIndex;
            });

            return mixedItems.map((mixedItem, mixedIdx) => {
              if (mixedItem.type === "filter") {
                const c = mixedItem.item;
                return (
                  <div
                    key={c.id}
                    className="grid grid-cols-[100px_1fr_1fr_1fr_auto] gap-3 items-center bg-white rounded-lg p-3 border border-slate-200"
                  >
                    {/* where / logic selector */}
                    <div>
                      {mixedIdx === 0 ? (
                        // First element in mixed list always shows "Where"
                        <div className="text-slate-500 font-semibold qb-text-label">Where</div>
                      ) : mixedIdx === 1 ? (
                        // Second element in mixed list can choose internal logic - only affects filters within this group
                        <WhiteSelect
                          value={group.internalLogic || "AND"}
                          onChange={(val) =>
                            setState((prev) => {
                              const prevGroups = getPrevGroups(prev);
                              const newInternalLogic = val as LogicalOperator;

                              const updateInternalLogicRecursive = (
                                groups: TagFilterGroup[],
                              ): TagFilterGroup[] => {
                                return groups.map((g) => {
                                  if (g.id === group.id) {
                                    // Only update the internal logic of this specific group, keep inter-group logic unchanged
                                    return {...g, internalLogic: newInternalLogic};
                                  } else if (g.groups) {
                                    return {...g, groups: updateInternalLogicRecursive(g.groups)};
                                  }
                                  return g;
                                });
                              };

                              const next = updateInternalLogicRecursive(prevGroups);
                              return {...prev, tags: next};
                            })
                          }
                          options={logicOptions}
                          wrapperClassName="w-full"
                          buttonClassName="h-8 px-2"
                          dropdownClassName="text-sm"
                        />
                      ) : (
                        // Other elements show read-only internal logic
                        <div className="w-full h-8 rounded-lg border border-slate-200 bg-slate-100 px-2 text-sm flex items-center text-slate-600 qb-text-label">
                          {(group.internalLogic || "AND") === "AND" ? "And" : "Or"}
                        </div>
                      )}
                    </div>

                    {/* tag */}
                    <div>
                      <WhiteSelect
                        value={c.field}
                        onChange={(val) => handleTagChange(group.id, c.id, val)}
                        options={[
                          {value: "", label: "Select tag"},
                          ...allTags.map((tag) => ({
                            value: tag,
                            label: tag,
                          })),
                        ]}
                        wrapperClassName="w-full"
                        buttonClassName="h-10 px-3"
                        dropdownClassName="text-sm"
                      />
                    </div>

                    {/* operator */}
                    <div>
                      <WhiteSelect
                        value={c.op}
                        onChange={(val) =>
                          updateClause(group.id, c.id, {
                            op: val as TagFilterClause["op"],
                          })
                        }
                        options={(() => {
                          const selectedField = allFields.find((f) => f.field === c.field);
                          const operators = selectedField?.operators || ["==", "!=", "=~", "!~"];
                          return operators.map((op) => ({value: op, label: op}));
                        })()}
                        wrapperClassName="w-full"
                        buttonClassName="h-10 px-3"
                        dropdownClassName="text-sm"
                      />
                    </div>

                    {/* value */}
                    <div className="relative">
                      <input
                        value={c.value}
                        onChange={(e) => {
                          updateClause(group.id, c.id, {value: e.target.value});
                          handleValueChange(c.id, e.target.value);
                        }}
                        onFocus={() => {
                          if (tagValues[c.id]?.length > 0) {
                            const filtered = tagValues[c.id].filter((s) =>
                              s.toLowerCase().includes(c.value.toLowerCase()),
                            );
                            setFilteredSuggestions((prev) => ({...prev, [c.id]: filtered}));
                            setShowSuggestions((prev) => ({...prev, [c.id]: filtered.length > 0}));
                          }
                        }}
                        onBlur={() => hideSuggestions(c.id)}
                        placeholder={c.op === "in" ? "v1, v2, v3" : "value"}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />

                      {/* Suggestions dropdown */}
                      {showSuggestions[c.id] && filteredSuggestions[c.id]?.length > 0 && (
                        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                          {filteredSuggestions[c.id].map((suggestion, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => selectSuggestion(group.id, c.id, suggestion)}
                              className="w-full text-left px-3 py-2 hover:bg-slate-100 first:rounded-t-lg last:rounded-b-lg text-sm"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* remove */}
                    <div className="text-right">
                      <button
                        onClick={() => {
                          // If it's a simple filter group and only has one filter, remove the entire group
                          if (isSimpleFilterGroup && group.rows.length === 1) {
                            removeGroup(group.id);
                          } else {
                            removeClause(group.id, c.id);
                          }
                        }}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              } else {
                // Render nested group
                const subGroup = mixedItem.item;
                // Use mixedIdx instead of separate groupIndex for consistent logic positioning
                return (
                  <div key={subGroup.id}>
                    {renderGroup(subGroup, mixedIdx, level + 1, group.internalLogic || "AND")}
                  </div>
                );
              }
            });
          })()}
        </div>

        {/* Add filter button for simple filter groups with multiple filters */}
        {isSimpleFilterGroup && group.rows.length > 1 && (
          <div className="mt-3">
            <button
              onClick={() => addClause(group.id)}
              className="inline-flex items-center gap-2 px-3 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm"
            >
              <span>＋</span>
              <span className="qb-button-text">Add filter</span>
            </button>
          </div>
        )}

        {/* Empty state for no filters */}
        {group.rows.length === 0 && (!group.groups || group.groups.length === 0) && (
          <div className="flex items-center justify-center py-8">
            <span className="text-slate-400 qb-text-label">No filters added</span>
          </div>
        )}
      </div>
    );
  };

  /** Add a simple filter group at root level with one filter */
  const addSimpleFilter = () => {
    setState((prev) => {
      const prevGroups = getPrevGroups(prev);
      // Inherit the logic from existing groups
      let inheritedLogic: LogicalOperator = "AND";
      if (prevGroups.length >= 2) {
        // If there are already 2+ groups, inherit from the second group's logic
        inheritedLogic = prevGroups[1].logic;
      } else if (prevGroups.length >= 1) {
        // If there's only 1 group, inherit from the first group's logic
        inheritedLogic = prevGroups[0].logic;
      }

      const newGroup: TagFilterGroup = {
        id: uid("group"),
        logic: inheritedLogic,
        internalLogic: "AND", // Default internal logic
        rows: [{id: uid("clause"), field: "", op: "==", value: ""}],
        groups: [],
        // No isFilterGroup flag, so it's a simple filter group
      };
      const next = [...prevGroups, newGroup];
      return {...prev, tags: next};
    });
  };

  return (
    <div className="w-[650px] max-w-full rounded-2xl bg-white border border-slate-200 shadow-2xl p-6">
      {groups.length === 0 && (
        <div className="text-slate-400 text-lg mb-4 qb-text-label">No filters added</div>
      )}

      <div className="space-y-4">{groups.map((g, groupIdx) => renderGroup(g, groupIdx))}</div>

      {/* Add filter group button - move both buttons here */}
      <div className="mt-6 flex items-center gap-4">
        <button
          onClick={addSimpleFilter}
          className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-300 hover:bg-slate-50"
        >
          <span className="text-lg leading-none">＋</span>
          <span className="font-medium text-amber-600 qb-button-text">Add filter</span>
        </button>
        <button
          onClick={() => addGroup()}
          className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-300 hover:bg-slate-50"
        >
          <span className="text-lg leading-none">＋</span>
          <span className="font-medium text-amber-600 qb-button-text">Add filter group</span>
        </button>
      </div>

      {/* Click outside to close dropdown */}
      {openDropdown && <div className="fixed inset-0 z-40" onClick={() => setOpenDropdown(null)} />}
    </div>
  );
}
