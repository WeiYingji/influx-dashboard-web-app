import type {
  FilterGroup as BuilderFilterGroup,
  TagCondition as BuilderTagCondition,
  TagFilterGroup as BuilderTagFilterGroup,
  Calculation,
  FilterClause,
  LogicalOperator,
  PanelType,
  QueryState,
  SubQueryState,
  TagClause,
  TagGroup,
} from "../../components/QueryBuilder/types";
import {apiClient} from "./client";
import type {
  FilterCondition as ApiFilterCondition,
  FilterGroup as ApiFilterGroup,
  TagCondition as ApiTagCondition,
  TagFilterGroup as ApiTagFilterGroup,
  BuildQueryRequest,
  ExecuteQueryRequest,
  ExecuteQueryResponse,
  FieldInfo,
} from "./types";

type BackendField =
  | FieldInfo
  | string
  | {
      field?: unknown;
      name?: unknown;
      type?: unknown;
      operators?: unknown;
      [key: string]: unknown;
    }
  | null
  | undefined;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const NORMALIZED_FIELD_TYPES = new Set<FieldInfo["type"]>(["float", "int", "string", "bool"]);

const normalizeFieldType = (value: unknown): FieldInfo["type"] => {
  if (typeof value === "string" && NORMALIZED_FIELD_TYPES.has(value as FieldInfo["type"])) {
    return value as FieldInfo["type"];
  }
  return "string";
};

const normalizeFieldInfo = (field: BackendField): FieldInfo => {
  if (typeof field === "string") {
    return {
      field,
      type: "string",
      operators: ["==", "!=", "=~", "!~"],
    };
  }

  if (field && typeof field === "object") {
    const candidate = field as Record<string, unknown>;
    const rawName = candidate.field ?? candidate.name;
    const name =
      typeof rawName === "string" && rawName.length > 0 ? rawName : String(rawName ?? "field");

    return {
      field: name,
      type: normalizeFieldType(candidate.type),
      operators: isStringArray(candidate.operators) ? candidate.operators : ["==", "!="],
    };
  }

  return {
    field: String(field ?? "field"),
    type: "string",
    operators: ["==", "!="],
  };
};

const cloneCalculation = (calc?: Calculation): Calculation | undefined => {
  if (!calc) return undefined;

  const cloned: Calculation = {
    fn: calc.fn,
  };

  if (Array.isArray(calc.columns) && calc.columns.length > 0) {
    cloned.columns = [...calc.columns];
  }

  if (typeof calc.keepFirst === "boolean") {
    cloned.keepFirst = calc.keepFirst;
  }

  if (typeof calc.nonNegative === "boolean") {
    cloned.nonNegative = calc.nonNegative;
  }

  if (typeof calc.initialZero === "boolean") {
    cloned.initialZero = calc.initialZero;
  }

  return cloned;
};

/** Format backend field data for frontend usage */
function formatFieldsForFrontend(backendFields: unknown): FieldInfo[] {
  if (!Array.isArray(backendFields)) {
    return [];
  }

  return backendFields.map((field) => normalizeFieldInfo(field as BackendField));
}

/** Validate TagFilterGroup structure */
function validateTagFilters(tagFilters: BuilderTagFilterGroup): boolean {
  if (!tagFilters || tagFilters.type !== "tag-group") return false;
  if (!["AND", "OR"].includes(tagFilters.op)) return false;
  if (!Array.isArray(tagFilters.items)) return false;

  return tagFilters.items.every((item) => {
    if (item.type === "tag-cond") {
      const cond = item as BuilderTagCondition;
      return cond.tagKey && cond.op && cond.tagValue !== undefined;
    } else if (item.type === "tag-group") {
      return validateTagFilters(item as BuilderTagFilterGroup);
    }
    return false;
  });
}

/** Convert frontend operator and value to backend format */
function mapOperatorAndValue(
  frontendOp: string,
  value: string,
): {op: ApiFilterCondition["op"]; value: string | number} {
  // Handle numeric conversion
  const numValue = Number(value);
  const isNumeric = !isNaN(numValue) && isFinite(numValue);

  switch (frontendOp) {
    // Compatibility with old operator values
    case "eq":
      return {op: "==", value: isNumeric ? numValue : value};
    case "neq":
      return {op: "!=", value: isNumeric ? numValue : value};
    case "gt":
      return {op: ">", value: isNumeric ? numValue : value};
    case "gte":
      return {op: ">=", value: isNumeric ? numValue : value};
    case "lt":
      return {op: "<", value: isNumeric ? numValue : value};
    case "lte":
      return {op: "<=", value: isNumeric ? numValue : value};

    // Directly use backend format operators
    case "==":
    case "!=":
    case ">":
    case ">=":
    case "<":
    case "<=":
      return {op: frontendOp as ApiFilterCondition["op"], value: isNumeric ? numValue : value};

    // Regex operators (approximate)
    case "=~":
    case "!~":
      // For regex operators, if value is not wrapped with /, treat as literal
      if (!value.startsWith("/") || !value.includes("/")) {
        // Treat as normal string match
        const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return {op: frontendOp as ApiFilterCondition["op"], value: `/${escapedValue}/`};
      }
      return {op: frontendOp as ApiFilterCondition["op"], value};

    // Special operator conversion
    case "contains":
      // contains -> regex
      return {op: "=~", value: `/.*${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*/`};
    case "startsWith":
      // startsWith -> regex
      return {op: "=~", value: `/^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*/`};
    case "in": {
      const values = value
        .split(",")
        .map((v) => v.trim())
        .filter((v) => v.length > 0);
      if (values.length === 1) {
        return {
          op: "==",
          value: Number.isNaN(Number(values[0])) ? values[0] : Number(values[0]),
        };
      }
      const escapedValues = values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      return {op: "=~", value: `/^(${escapedValues.join("|")})$/`};
    }

    default:
      console.warn(
        `[mapOperatorAndValue] Unknown operator "${frontendOp}", defaulting to equality`,
      );
      return {op: "==", value: isNumeric ? numValue : value};
  }
}

type BackendFilterCondition = ApiFilterCondition;
type BackendFilterGroup = ApiFilterGroup;
type BackendFilterItem = BackendFilterCondition | BackendFilterGroup;

const sanitizeLogicalOperator = (value?: string | LogicalOperator): LogicalOperator =>
  value === "OR" ? "OR" : "AND";

const isClauseValid = (row: FilterClause | undefined): row is FilterClause =>
  Boolean(
    row &&
      typeof row.field === "string" &&
      row.field.trim() !== "" &&
      typeof row.op === "string" &&
      row.value !== undefined &&
      row.value !== null &&
      row.value !== "",
  );

const buildBackendGroup = (group: BuilderFilterGroup): BackendFilterItem | null => {
  const items: BackendFilterItem[] = [];

  if (Array.isArray(group.rows)) {
    group.rows.filter(isClauseValid).forEach((row) => {
      const {op, value} = mapOperatorAndValue(row.op, row.value);
      items.push({
        type: "cond",
        field: row.field.trim(),
        op,
        value,
      });
    });
  }

  if (Array.isArray(group.groups)) {
    group.groups.forEach((subGroup) => {
      const result = buildBackendGroup(subGroup);
      if (result) {
        items.push(result);
      }
    });
  }

  if (items.length === 0) {
    return null;
  }

  if (items.length === 1 && items[0].type === "cond") {
    return items[0];
  }

  const op = sanitizeLogicalOperator(group.internalLogic ?? group.logic);
  console.log(`[convertFiltersToBackend] Group ${group.id} internal op:`, op);

  return {
    type: "group",
    op,
    items,
  };
};

const resolveTopLevelLogic = (groups: BuilderFilterGroup[]): LogicalOperator => {
  if (groups.length >= 2 && groups[1]) {
    return sanitizeLogicalOperator(groups[1].logic);
  }
  if (groups.length >= 1 && groups[0]) {
    return sanitizeLogicalOperator(groups[0].logic);
  }
  return "AND";
};

function convertFiltersToBackend(filters: BuilderFilterGroup[]): BackendFilterGroup | undefined {
  if (!filters || filters.length === 0) {
    return undefined;
  }

  console.log("[convertFiltersToBackend] Input filters:", JSON.stringify(filters, null, 2));

  const processedGroups: BackendFilterItem[] = [];

  filters.forEach((group) => {
    const result = buildBackendGroup(group);
    if (result) {
      processedGroups.push(result);
    }
  });

  if (processedGroups.length === 0) {
    return undefined;
  }

  const topLevelLogic = resolveTopLevelLogic(filters);
  console.log("[convertFiltersToBackend] Final top-level logic:", topLevelLogic);

  const result: BackendFilterGroup = {
    type: "group",
    op: topLevelLogic,
    items: processedGroups,
  };

  console.log("[convertFiltersToBackend] Top-level group result:", JSON.stringify(result, null, 2));
  return result;
}

const isTagGroupArray = (value: unknown): value is TagGroup[] =>
  Array.isArray(value) &&
  value.every((item) =>
    Boolean(item && typeof item === "object" && Array.isArray((item as TagGroup).rows)),
  );

/** Convert TagGroup[] to TagFilterGroup format */
function convertTagsToTagFilters(tags: TagGroup[]): ApiTagFilterGroup | undefined {
  if (!tags || tags.length === 0) return undefined;

  // Debug: print original tags data
  console.log("[convertTagsToTagFilters] Input tags:", JSON.stringify(tags, null, 2));

  // Recursively process a single group
  function processGroup(group: TagGroup): ApiTagFilterGroup | ApiTagCondition | null {
    if (!group) return null;

    const items: (ApiTagCondition | ApiTagFilterGroup)[] = [];

    // Process current group's rows (conditions)
    if (group.rows && Array.isArray(group.rows)) {
      group.rows.forEach((row: TagClause) => {
        if (
          row.field &&
          row.op &&
          row.value !== undefined &&
          row.value !== null &&
          row.value !== ""
        ) {
          const {op} = mapOperatorAndValue(row.op, row.value);
          const condition: ApiTagCondition = {
            type: "tag-cond",
            tagKey: row.field.trim(),
            op,
            tagValue: String(row.value).trim(),
          };
          items.push(condition);
        }
      });
    }

    // Recursively process subgroups
    if (group.groups && Array.isArray(group.groups) && group.groups.length > 0) {
      group.groups.forEach((subGroup: TagGroup) => {
        const subResult = processGroup(subGroup);
        if (subResult) {
          items.push(subResult);
        }
      });
    }

    if (items.length === 0) return null;

    // If only one condition and no subgroups, return the condition directly (no wrapper)
    if (items.length === 1 && items[0].type === "tag-cond") {
      return items[0];
    }

    // Each group's internal filters are connected by internalLogic
    // This is the internal logic relationship within the group (e.g., multiple conditions in the first where)
    const groupOp: ApiTagFilterGroup["op"] = group.internalLogic === "OR" ? "OR" : "AND";

    console.log(`[convertTagsToTagFilters] Group ${group.id} internal op:`, groupOp);

    return {
      type: "tag-group",
      op: groupOp,
      items,
    };
  }

  // Process all top-level groups

  const processedGroups: (ApiTagCondition | ApiTagFilterGroup)[] = [];

  // Top-level logic: relationship between multiple groups (where blocks)
  // This is the "implicit top-level group" logic
  //
  // Important: According to user interaction logic, should read from the logic field of the second and later groups
  // Because the selector at the second position (Or/And) controls the relationship between groups
  // The logic of the first group may be used to pass this value, but the actual controller is the second group
  let topLevelLogic: "AND" | "OR" = "AND";

  // Strategy:
  // 1. If there is a second group, read logic from the second group (because the selector at the second position controls top-level logic)
  // 2. If only one group, read logic from the first group
  // 3. If no logic, default to AND
  if (tags.length >= 2 && tags[1] && tags[1].logic) {
    topLevelLogic = tags[1].logic;
    console.log(
      `[convertTagsToTagFilters] Using logic from 2nd group (${tags[1].id}):`,
      topLevelLogic,
    );
  } else if (tags.length >= 1 && tags[0] && tags[0].logic) {
    topLevelLogic = tags[0].logic;
    console.log(
      `[convertTagsToTagFilters] Using logic from 1st group (${tags[0].id}):`,
      topLevelLogic,
    );
  }

  console.log("[convertTagsToTagFilters] Final top-level logic:", topLevelLogic);

  tags.forEach((group) => {
    const result = processGroup(group);
    if (result) {
      processedGroups.push(result);
    }
  });

  if (processedGroups.length === 0) return undefined;

  // If only one group (only one where)
  if (processedGroups.length === 1) {
    const single = processedGroups[0];
    // If it's a single condition, wrap as a group
    if (single.type === "tag-cond") {
      const result: ApiTagFilterGroup = {
        type: "tag-group",
        op: "AND",
        items: [single],
      };
      console.log("[convertTagsToTagFilters] Single condition result:", result);
      return result;
    }
    // If already a group, return directly (the group already has correct op)
    console.log("[convertTagsToTagFilters] Single group result:", single);
    return single as ApiTagFilterGroup;
  }

  // Multiple top-level groups (multiple where): connect them with topLevelLogic
  // This is the "implicit top-level group"
  const finalOp: ApiTagFilterGroup["op"] = topLevelLogic === "OR" ? "OR" : "AND";
  const result: ApiTagFilterGroup = {
    type: "tag-group",
    op: finalOp,
    items: processedGroups,
  };
  console.log("[convertTagsToTagFilters] Multiple groups result:", JSON.stringify(result, null, 2));
  return result;
}

function toRenamePayload(rename?: Record<string, string>) {
  if (!rename) return undefined;

  const sanitizedEntries = Object.entries(rename).filter(
    ([from, to]) => typeof from === "string" && typeof to === "string" && from.trim() && to.trim(),
  );

  if (sanitizedEntries.length === 0) return undefined;

  return {
    columns: sanitizedEntries.reduce(
      (acc, [from, to]) => {
        acc[from] = to.trim();
        return acc;
      },
      {} as Record<string, string>,
    ),
  };
}

/** Map frontend QueryState to backend /query/build schema */
function toBuildPayload(state: QueryState): BuildQueryRequest {
  // Properly handle time range conversion
  let start: string = "-1h"; // Default value
  let end: string | undefined = undefined;

  console.log("[toBuildPayload] Processing time state:", state.time);

  if (state.time) {
    if (state.time.kind === "relative") {
      start = state.time.value || "-1h";
      console.log("[toBuildPayload] Using relative time:", start);
    } else if (state.time.kind === "absolute") {
      // Handle absolute time format
      start = state.time.from || "-1h";
      end = state.time.to;

      // Ensure absolute time is in correct RFC3339 format
      if (start && !start.startsWith("-")) {
        // datetime-local format: "2024-09-01T00:00"
        if (start.includes("T") && !start.endsWith("Z") && !start.includes("+")) {
          start = start + ":00Z";
        }
        // Space-separated format: "2024-09-01 00:00"
        else if (start.includes(" ")) {
          start = start.replace(" ", "T") + ":00Z";
        }
        console.log("[toBuildPayload] Converted start time:", start);
      }

      if (end && !end.startsWith("-")) {
        // datetime-local format: "2024-10-02T00:00"
        if (end.includes("T") && !end.endsWith("Z") && !end.includes("+")) {
          end = end + ":00Z";
        }
        // Space-separated format: "2024-10-02 00:00"
        else if (end.includes(" ")) {
          end = end.replace(" ", "T") + ":00Z";
        }
        console.log("[toBuildPayload] Converted end time:", end);
      }
    }
  }

  // Handle tagFilters - support two formats
  let validTagFilters: ApiTagFilterGroup | undefined = undefined;

  // Prefer state.tagFilters (if exists)
  if (state.tagFilters && validateTagFilters(state.tagFilters)) {
    validTagFilters = state.tagFilters as unknown as ApiTagFilterGroup;
  }
  // Otherwise try to convert from state.tags
  else if (state.tags && Array.isArray(state.tags) && state.tags.length > 0) {
    try {
      validTagFilters = convertTagsToTagFilters(state.tags);
    } catch (error) {
      console.warn("[toBuildPayload] Error converting tags to tagFilters:", error);
    }
  }

  // Handle fields - support multiple formats
  let fieldNames: {include?: string[]; exclude?: string[]} | undefined;
  if (Array.isArray(state.fields)) {
    if (typeof state.fields[0] === "string") {
      fieldNames = {include: state.fields as string[], exclude: []};
    } else if (isTagGroupArray(state.fields)) {
      const fieldList: string[] = [];
      state.fields.forEach((group) => {
        group.rows?.forEach((row) => {
          if (row.field && !fieldList.includes(row.field)) {
            fieldList.push(row.field);
          }
        });
      });
      fieldNames = fieldList.length > 0 ? {include: fieldList, exclude: []} : undefined;
    }
  }

  const convertedFilters = convertFiltersToBackend(state.filters);

  const payload: BuildQueryRequest = {
    bucket: state.bucket ?? "",
    measurements: state.measurement ? [state.measurement] : [],
    timeRange: {start, ...(end ? {end} : {})},
  };

  if (fieldNames) {
    payload.fieldNames = fieldNames;
  }

  if (convertedFilters) {
    payload.filters = convertedFilters;
  }

  if (validTagFilters) {
    payload.tagFilters = validTagFilters;
  }

  const calcPayload = cloneCalculation(state.calculation);
  if (calcPayload) {
    payload.calculation = calcPayload;
  }

  const renamePayload = toRenamePayload(state.rename);
  if (renamePayload) {
    payload.rename = renamePayload;
  }

  // Add pivot configuration if present
  if (state.pivot) {
    payload.pivot = {
      rowKey: state.pivot.rowKeys || [],
      columnKey: state.pivot.columnKeys || [],
      valueColumn: state.pivot.valueKeys || "",
    };
  }

  // Debug output
  console.log("[toBuildPayload] Original time state:", state.time);
  console.log("[toBuildPayload] Converted time range:", {start, end});
  console.log("[toBuildPayload] Final payload timeRange:", payload.timeRange);
  console.log("[toBuildPayload] Original filters:", state.filters);
  console.log("[toBuildPayload] Converted filters:", convertedFilters);
  console.log("[toBuildPayload] Original tags:", state.tags);
  console.log("[toBuildPayload] Original tagFilters:", state.tagFilters);
  console.log("[toBuildPayload] Final tagFilters:", validTagFilters);
  console.log("[toBuildPayload] Pivot config:", state.pivot);

  return payload;
}

/** Map SubQueryState to backend /query/build schema for subqueries */
function toSubQueryPayload(subQuery: SubQueryState): BuildQueryRequest {
  // Properly handle time range conversion
  let start: string = "-1h"; // Default value
  let end: string | undefined = undefined;

  if (subQuery.time) {
    if (subQuery.time.kind === "relative") {
      start = subQuery.time.value || "-1h";
    } else if (subQuery.time.kind === "absolute") {
      start = subQuery.time.from || "-1h";
      end = subQuery.time.to;

      // Ensure absolute time is in correct RFC3339 format
      if (start && !start.startsWith("-")) {
        if (start.includes("T") && !start.endsWith("Z") && !start.includes("+")) {
          start = start + ":00Z";
        } else if (start.includes(" ")) {
          start = start.replace(" ", "T") + ":00Z";
        }
      }

      if (end && !end.startsWith("-")) {
        if (end.includes("T") && !end.endsWith("Z") && !end.includes("+")) {
          end = end + ":00Z";
        } else if (end.includes(" ")) {
          end = end.replace(" ", "T") + ":00Z";
        }
      }
    }
  }

  // Handle tagFilters - support two formats
  let validTagFilters: ApiTagFilterGroup | undefined = undefined;

  if (subQuery.tagFilters && validateTagFilters(subQuery.tagFilters)) {
    validTagFilters = subQuery.tagFilters as unknown as ApiTagFilterGroup;
  } else if (subQuery.tags && Array.isArray(subQuery.tags) && subQuery.tags.length > 0) {
    try {
      validTagFilters = convertTagsToTagFilters(subQuery.tags);
    } catch (error) {
      console.warn("[toSubQueryPayload] Error converting tags to tagFilters:", error);
    }
  }

  // Handle fields - support multiple formats
  let fieldNames: {include?: string[]; exclude?: string[]} | undefined;
  if (Array.isArray(subQuery.fields)) {
    if (typeof subQuery.fields[0] === "string") {
      fieldNames = {include: subQuery.fields as string[], exclude: []};
    } else if (isTagGroupArray(subQuery.fields)) {
      const fieldList: string[] = [];
      subQuery.fields.forEach((group) => {
        group.rows?.forEach((row) => {
          if (row.field && !fieldList.includes(row.field)) {
            fieldList.push(row.field);
          }
        });
      });
      fieldNames = fieldList.length > 0 ? {include: fieldList, exclude: []} : undefined;
    }
  }

  const convertedFilters = convertFiltersToBackend(subQuery.filters);

  const payload: BuildQueryRequest = {
    bucket: subQuery.bucket ?? "",
    measurements: subQuery.measurement ? [subQuery.measurement] : [],
    timeRange: {start, ...(end ? {end} : {})},
  };

  if (fieldNames) {
    payload.fieldNames = fieldNames;
  }

  if (convertedFilters) {
    payload.filters = convertedFilters;
  }

  if (validTagFilters) {
    payload.tagFilters = validTagFilters;
  }

  const subCalcPayload = cloneCalculation(subQuery.calculation);
  if (subCalcPayload) {
    payload.calculation = subCalcPayload;
  }

  const renamePayload = toRenamePayload(subQuery.rename);
  if (renamePayload) {
    payload.rename = renamePayload;
  }

  // Add pivot configuration if present
  if (subQuery.pivot) {
    payload.pivot = {
      rowKey: subQuery.pivot.rowKeys || [],
      columnKey: subQuery.pivot.columnKeys || [],
      valueColumn: subQuery.pivot.valueKeys || "",
    };
  }

  return payload;
}

export const QueryAPI = {
  /** Get buckets list */
  async getBuckets(): Promise<string[]> {
    logApiCall("GET", "/query/buckets");
    const {data} = await apiClient.get("/query/buckets");
    logApiResponse("/query/buckets", data);

    // Handle different response formats
    if (Array.isArray(data)) {
      // Direct array
      console.log("[QueryAPI] Using direct array format for buckets:", data);
      return data;
    } else if (data && Array.isArray(data.buckets)) {
      // Wrapped in buckets field
      console.log("[QueryAPI] Using wrapped format for buckets:", data.buckets);
      return data.buckets;
    } else if (data && Array.isArray(data.data)) {
      // Wrapped in data field
      console.log("[QueryAPI] Using data wrapper format for buckets:", data.data);
      return data.data;
    }

    // Default to empty array
    console.warn("Unexpected buckets response format:", data);
    return [];
  },

  /** Get measurements list */
  async getMeasurements(bucket: string): Promise<string[]> {
    logApiCall("GET", "/query/measurements", {bucket});
    const {data} = await apiClient.get("/query/measurements", {
      params: {bucket},
    });

    // Handle different response formats
    if (Array.isArray(data)) {
      // Direct array
      return data;
    } else if (data && Array.isArray(data.measurements)) {
      // Wrapped in measurements field
      return data.measurements;
    } else if (data && Array.isArray(data.data)) {
      // Wrapped in data field
      return data.data;
    }

    // Default to empty array
    console.warn("Unexpected measurements response format:", data);
    return [];
  },

  /** Get fields list */
  async getFields(
    bucket: string,
    measurement: string,
    time_start: string,
    time_end?: string,
  ): Promise<FieldInfo[]> {
    logApiCall("GET", "/query/fields", {bucket, measurement, time_start, time_end});
    const {data} = await apiClient.get("/query/fields", {
      params: {bucket, measurements: measurement, time_start, time_end},
    });

    // Handle different response formats
    let fields = [];
    if (Array.isArray(data)) {
      // Direct array
      fields = data;
    } else if (data && Array.isArray(data.fields)) {
      // Wrapped in fields field
      fields = data.fields;
    } else if (data && Array.isArray(data.data)) {
      // Wrapped in data field
      fields = data.data;
    } else {
      console.warn("Unexpected fields response format:", data);
    }

    return formatFieldsForFrontend(fields);
  },

  /** Get tag key list */
  async getTags(
    bucket: string,
    measurement: string,
    time_start: string,
    time_end?: string,
  ): Promise<string[]> {
    try {
      logApiCall("GET", "/query/tag-keys", {
        bucket,
        measurements: measurement,
        time_start,
        time_end,
      });
      const {data} = await apiClient.get("/query/tag-keys", {
        params: {bucket, measurements: measurement, time_start, time_end},
      });
      logApiResponse("/query/tag-keys", data);
      return data.tags ?? [];
    } catch (error) {
      console.warn("Error fetching tags from backend:", error);
      return [];
    }
  },

  /** Get value list for a specific tag */
  async getTagValues(
    bucket: string,
    measurement: string,
    tagKey: string,
    time_start: string,
    time_end?: string,
  ): Promise<string[]> {
    try {
      logApiCall("GET", "/query/tag-values", {
        bucket,
        measurements: measurement,
        tag_key: tagKey,
        time_start,
        time_end,
      });
      const {data} = await apiClient.get("/query/tag-values", {
        params: {bucket, measurements: measurement, tag_key: tagKey, time_start, time_end},
      });
      logApiResponse("/query/tag-values", data);

      // Backend return format: {key: string, values: string[]}
      if (data && Array.isArray(data.values)) {
        return data.values;
      } else if (Array.isArray(data)) {
        // Compatible with possible direct array return format
        return data;
      }

      return [];
    } catch (error) {
      console.warn("Error fetching tag values from backend:", error);
      return [];
    }
  },

  /** Build Flux query from request */
  async buildQuery(request: BuildQueryRequest, signal?: AbortSignal): Promise<string> {
    logApiCall("POST", "/query/build", request);
    const {data} = await apiClient.post<{fluxQuery: string}>("/query/build", request, {signal});
    return data.fluxQuery;
  },

  /** Generate Flux (via backend /query/build) */
  async buildFlux(state: QueryState, signal?: AbortSignal): Promise<string> {
    const payload = toBuildPayload(state);
    return this.buildQuery(payload, signal);
  },

  /** Generate Union Flux (via backend /query/build) */
  async buildUnionFlux(subQueries: SubQueryState[], signal?: AbortSignal): Promise<string> {
    if (subQueries.length < 2) {
      throw new Error("Union requires at least 2 subqueries");
    }

    // First subquery as main query
    const mainQuery = toSubQueryPayload(subQueries[0]);

    // Remaining subqueries as subQueries array
    const subQueryPayloads = subQueries.slice(1).map((subQuery) => toSubQueryPayload(subQuery));

    const payload: BuildQueryRequest = {
      ...mainQuery,
      subQueries: subQueryPayloads,
      operation: "union" as const,
    };

    console.log("[buildUnionFlux] Union payload:", JSON.stringify(payload, null, 2));

    return this.buildQuery(payload, signal);
  },

  /** Execute Flux query */
  async executeQuery(
    request: ExecuteQueryRequest,
    signal?: AbortSignal,
  ): Promise<ExecuteQueryResponse> {
    logApiCall("POST", "/query/execute", {
      fluxQuery: request.fluxQuery.substring(0, 100) + "...",
      panelType: request.panelType,
    });
    const {data} = await apiClient.post("/query/execute", request, {signal});
    return data;
  },

  /** Execute Flux (via backend /query/execute) */
  async executeFlux(
    fluxQuery: string,
    panelType: ExecuteQueryRequest["panelType"] = "timeseries",
    signal?: AbortSignal,
  ) {
    return this.executeQuery({fluxQuery, panelType}, signal);
  },

  /** Execute Flux with panel type (via backend /query/execute) */
  async executeFluxWithPanel(
    fluxQuery: string,
    panelType: "table" | PanelType,
    signal?: AbortSignal,
  ) {
    return this.executeQuery({fluxQuery, panelType}, signal);
  },

  /** One step: build + execute */
  async buildAndExecute(state: QueryState, signal?: AbortSignal) {
    const flux = await this.buildFlux(state, signal);
    return this.executeFlux(flux, "timeseries", signal);
  },

  /** Get renameable columns based on pivot configuration */
  async getRenameableColumns(
    bucket: string,
    measurement: string,
    time_start: string,
    time_end?: string,
    pivot?: {rowKey: string[]; columnKey: string[]; valueColumn: string},
  ): Promise<string[]> {
    try {
      logApiCall("GET", "/query/rename-columns", {
        bucket,
        measurements: measurement,
        time_start,
        time_end,
        pivot,
      });

      const params: Record<string, string> = {
        bucket,
        measurements: measurement,
        time_start,
      };

      if (time_end) {
        params.time_end = time_end;
      }

      if (pivot) {
        params.pivot = JSON.stringify(pivot);
      }

      const {data} = await apiClient.get("/query/rename-columns", {params});
      logApiResponse("/query/rename-columns", data);

      // Handle response format
      if (data && Array.isArray(data.columns)) {
        return data.columns;
      } else if (Array.isArray(data)) {
        return data;
      }

      return [];
    } catch (error) {
      console.warn("Error fetching renameable columns from backend:", error);
      return [];
    }
  },

  // TODO delete this function
  /** Frontend generates Flux query as fallback */
  generateFallbackFlux(state: QueryState): string {
    const lines: string[] = [];

    // Basic from and range
    lines.push(`from(bucket: "${state.bucket || "unknown"}")`);

    // Time range
    const timeValue = state.time?.kind === "relative" ? state.time.value || "-1h" : "-1h";
    lines.push(`  |> range(start: ${timeValue})`);

    // Measurement filter
    if (state.measurement) {
      lines.push(`  |> filter(fn: (r) => r._measurement == "${state.measurement}")`);
    }

    // Field selection
    if (state.fields && Array.isArray(state.fields) && state.fields.length > 0) {
      if (typeof state.fields[0] === "string") {
        // Simple string array
        const fieldList = state.fields as string[];
        if (fieldList.length === 1) {
          lines.push(`  |> filter(fn: (r) => r._field == "${fieldList[0]}")`);
        } else {
          const fieldExpr = fieldList.map((f) => `r._field == "${f}"`).join(" or ");
          lines.push(`  |> filter(fn: (r) => ${fieldExpr})`);
        }
      }
    }

    // Field value filters
    if (state.filters && Array.isArray(state.filters) && state.filters.length > 0) {
      try {
        const filterExpressions: string[] = [];

        state.filters.forEach((group) => {
          if (group.rows && Array.isArray(group.rows)) {
            const validRows = group.rows.filter(
              (row) =>
                row.field &&
                typeof row.field === "string" &&
                row.field.trim() !== "" &&
                row.op &&
                row.value !== undefined &&
                row.value !== null &&
                row.value !== "",
            );

            if (validRows.length > 0) {
              const rowExpressions = validRows.map((row) => {
                try {
                  const {op, value} = mapOperatorAndValue(row.op, String(row.value));
                  let valueStr: string;

                  // Properly handle different value types
                  if (op === "=~" || op === "!~") {
                    // Regex operator - no quotes
                    if (typeof value === "string" && value.startsWith("/") && value.includes("/")) {
                      valueStr = value;
                    } else {
                      valueStr = `/${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`;
                    }
                  } else if (typeof value === "string") {
                    // String value needs quotes and escaping
                    valueStr = `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
                  } else {
                    // Numeric and boolean values as is
                    valueStr = String(value);
                  }

                  return `(r._field == "${row.field.trim()}" and r._value ${op} ${valueStr})`;
                } catch (rowError) {
                  console.warn("[generateFallbackFlux] Error processing row:", row, rowError);
                  return `// Error processing filter for field "${row.field}"`;
                }
              });

              // Filter out error expressions
              const validExpressions = rowExpressions.filter((expr) => !expr.startsWith("//"));

              if (validExpressions.length > 0) {
                if (validExpressions.length === 1) {
                  filterExpressions.push(validExpressions[0]);
                } else {
                  const logic = group.logic || "AND";
                  filterExpressions.push(`(${validExpressions.join(` ${logic.toLowerCase()} `)})`);
                }
              }
            }
          }
        });

        if (filterExpressions.length > 0) {
          if (filterExpressions.length === 1) {
            lines.push(`  |> filter(fn: (r) => ${filterExpressions[0]})`);
          } else {
            lines.push(`  |> filter(fn: (r) => ${filterExpressions.join(" and ")})`);
          }
        }
      } catch (filterError) {
        console.warn("[generateFallbackFlux] Error processing filters:", filterError);
        lines.push(`  // Filter processing error: ${filterError}`);
      }
    }

    // End
    lines.push(`  |> yield(name: "result")`);

    const fluxQuery = lines.join("\n");
    console.log("[generateFallbackFlux] Generated fallback Flux:", fluxQuery);

    return `// Backend error - using frontend-generated Flux query\n${fluxQuery}`;
  },
};

/** Helper: create tag condition */
export function createTagCondition(
  tagKey: string,
  op: BuilderTagCondition["op"],
  tagValue: string,
): BuilderTagCondition {
  return {
    type: "tag-cond",
    tagKey,
    op,
    tagValue,
  };
}

/** Helper: create tag group */
export function createTagGroup(
  op: "AND" | "OR",
  items: (BuilderTagCondition | BuilderTagFilterGroup)[],
): BuilderTagFilterGroup {
  return {
    type: "tag-group",
    op,
    items,
  };
}

/** Validate API response data format */
export function validateApiResponse(
  data: unknown,
  expectedFields: string[],
): data is Record<string, unknown> {
  if (!data || typeof data !== "object") {
    return false;
  }

  return expectedFields.every((field) => Object.prototype.hasOwnProperty.call(data, field));
}

/** Safely get nested property */
export function safeGet<T = unknown>(
  obj: unknown,
  path: string,
  defaultValue: T | null = null,
): T | null {
  if (!obj || typeof obj !== "object") {
    return defaultValue;
  }

  const keys = path.split(".");
  let current: unknown = obj;

  for (const key of keys) {
    if (
      !current ||
      typeof current !== "object" ||
      !Object.prototype.hasOwnProperty.call(current, key)
    ) {
      return defaultValue;
    }
    current = (current as Record<string, unknown>)[key];
  }

  return (current as T) ?? defaultValue;
}

/** Log API call helper */
export function logApiCall(
  method: string,
  endpoint: string,
  params?: Record<string, unknown>,
): void {
  if (process.env.NODE_ENV === "development") {
    console.log(`[QueryAPI] ${method.toUpperCase()} ${endpoint}`, params ? {params} : "");
  }
}

/** Debug log helper */
export function logApiResponse(endpoint: string, data: unknown): void {
  if (process.env.NODE_ENV === "development") {
    console.log(`[QueryAPI Response] ${endpoint}:`, data);
  }
}
