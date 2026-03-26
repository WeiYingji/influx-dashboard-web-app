import {QueryAPI} from "~/lib/api/query";
import type {PivotConfig, TimeRange} from "./types";

// Validate if the time format is valid
function isValidTimeFormat(timeStr: string): boolean {
  // Check relative time format (e.g. -1h, -30m, -7d)
  if (timeStr.startsWith("-")) {
    return /^-\d+[mhdw]o?$/.test(timeStr);
  }

  // Check RFC3339/ISO 8601 format
  // Allowed formats: 2024-09-01T00:00:00Z, 2024-09-01T00:00:00+00:00
  if (timeStr.includes("T")) {
    try {
      const date = new Date(timeStr);
      return !isNaN(date.getTime()) && date.toISOString().startsWith(timeStr.substring(0, 19));
    } catch {
      return false;
    }
  }

  return false;
}

// Convert time state to API parameters
function convertTimeRangeToParams(timeRange?: TimeRange): {timeStart: string; timeEnd?: string} {
  if (!timeRange) {
    return {timeStart: "-1h"};
  }

  if (timeRange.kind === "relative") {
    return {timeStart: timeRange.value || "-1h"};
  }

  if (timeRange.kind === "absolute") {
    // Ensure absolute time format is correct
    let timeStart = timeRange.from || "-1h";
    let timeEnd = timeRange.to;

    // Convert datetime-local format to RFC3339 format
    if (timeStart && !timeStart.startsWith("-")) {
      // datetime-local format: "2024-09-01T00:00"
      if (timeStart.includes("T") && !timeStart.endsWith("Z") && !timeStart.includes("+")) {
        timeStart = timeStart + ":00Z";
      }
      // Space-separated format: "2024-09-01 00:00"
      else if (timeStart.includes(" ")) {
        timeStart = timeStart.replace(" ", "T") + ":00Z";
      }
      // If already full ISO format, keep unchanged
      console.log("[convertTimeRangeToParams] Converted timeStart:", timeStart);
    }

    if (timeEnd && !timeEnd.startsWith("-")) {
      // datetime-local format: "2024-10-02T00:00"
      if (timeEnd.includes("T") && !timeEnd.endsWith("Z") && !timeEnd.includes("+")) {
        timeEnd = timeEnd + ":00Z";
      }
      // Space-separated format: "2024-10-02 00:00"
      else if (timeEnd.includes(" ")) {
        timeEnd = timeEnd.replace(" ", "T") + ":00Z";
      }
      console.log("[convertTimeRangeToParams] Converted timeEnd:", timeEnd);
    }

    // Validate converted time format
    if (!isValidTimeFormat(timeStart)) {
      console.warn("[convertTimeRangeToParams] Invalid timeStart format:", timeStart);
      timeStart = "-1h";
    }

    if (timeEnd && !isValidTimeFormat(timeEnd)) {
      console.warn("[convertTimeRangeToParams] Invalid timeEnd format:", timeEnd);
      timeEnd = undefined;
    }

    return {timeStart, timeEnd};
  }

  return {timeStart: "-1h"};
}

// Get bucket list from backend
export async function listBuckets(): Promise<string[]> {
  console.log("[data.ts] Calling QueryAPI.getBuckets()...");
  try {
    const result = await QueryAPI.getBuckets();
    console.log("[data.ts] QueryAPI.getBuckets() result:", result);
    return result;
  } catch (error) {
    console.error("[data.ts] Error in QueryAPI.getBuckets():", error);
    throw error;
  }
}

// Get measurement list from backend
export async function listMeasurements(bucket: string): Promise<string[]> {
  if (!bucket) return [];
  return QueryAPI.getMeasurements(bucket);
}

// Field info with operators
export type FieldInfo = {
  field: string;
  type: "float" | "int" | "string" | "bool";
  operators: string[];
};

type RawField =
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

const VALID_FIELD_TYPES = new Set<FieldInfo["type"]>(["float", "int", "string", "bool"]);

const toFieldType = (value: unknown): FieldInfo["type"] => {
  if (typeof value === "string" && VALID_FIELD_TYPES.has(value as FieldInfo["type"])) {
    return value as FieldInfo["type"];
  }
  return "string";
};

const toOperators = (value: unknown): string[] => {
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return ["==", "!="];
};

const normalizeFieldInfo = (field: RawField): FieldInfo => {
  if (typeof field === "string") {
    return {
      field,
      type: "string",
      operators: ["==", "!=", "=~", "!~"],
    };
  }

  if (field && typeof field === "object") {
    const candidate = field as Record<string, unknown>;
    const inferredName = candidate.field ?? candidate.name;
    const fieldName =
      typeof inferredName === "string" && inferredName
        ? inferredName
        : String(candidate.field ?? candidate.name ?? "field");

    return {
      field: fieldName,
      type: toFieldType(candidate.type),
      operators: toOperators(candidate.operators ?? ["==", "!="]),
    };
  }

  return {
    field: String(field ?? "field"),
    type: "string",
    operators: ["==", "!="],
  };
};

// Get field list from backend
export async function listFields(
  bucket: string,
  measurement: string,
  timeRange?: TimeRange,
): Promise<FieldInfo[]> {
  if (!bucket || !measurement) return [];
  try {
    const {timeStart, timeEnd} = convertTimeRangeToParams(timeRange);
    console.log("[listFields] Converting time range:", {
      input: timeRange,
      output: {timeStart, timeEnd},
    });

    const result = await QueryAPI.getFields(bucket, measurement, timeStart, timeEnd);
    console.log("[listFields] Raw API result:", result);

    // Return the complete field objects with operators
    if (Array.isArray(result)) {
      return result.map(normalizeFieldInfo);
    }
    return [];
  } catch (error) {
    console.error("Error fetching fields:", error);
    return [];
  }
}

// Get tag list from backend
export async function listTags(
  bucket: string,
  measurement: string,
  timeRange?: TimeRange,
): Promise<string[]> {
  if (!bucket || !measurement) return [];
  try {
    const {timeStart, timeEnd} = convertTimeRangeToParams(timeRange);
    return await QueryAPI.getTags(bucket, measurement, timeStart, timeEnd);
  } catch (error) {
    console.error("Error fetching tags:", error);
    return [];
  }
}

// Get tag values for a specific tag key
export async function listTagValues(
  bucket: string,
  measurement: string,
  tagKey: string,
  timeRange?: TimeRange,
): Promise<string[]> {
  if (!bucket || !measurement || !tagKey) return [];
  try {
    const {timeStart, timeEnd} = convertTimeRangeToParams(timeRange);
    return await QueryAPI.getTagValues(bucket, measurement, tagKey, timeStart, timeEnd);
  } catch (error) {
    console.error("Error fetching tag values:", error);
    return [];
  }
}

// Get field details with metadata
export async function listFieldsWithMetadata(
  bucket: string,
  measurement: string,
  timeRange?: TimeRange,
): Promise<Array<{field: string; type: string; operators: string[]}>> {
  if (!bucket || !measurement) return [];
  try {
    const {timeStart, timeEnd} = convertTimeRangeToParams(timeRange);
    const fields = await QueryAPI.getFields(bucket, measurement, timeStart, timeEnd);
    return Array.isArray(fields) ? fields : [];
  } catch (error) {
    console.error("Error fetching field metadata:", error);
    return [];
  }
}

// Get renameable columns based on pivot configuration
export async function listRenameableColumns(
  bucket: string,
  measurement: string,
  timeRange?: TimeRange,
  pivot?: PivotConfig,
): Promise<string[]> {
  if (!bucket || !measurement) return [];
  try {
    const {timeStart, timeEnd} = convertTimeRangeToParams(timeRange);

    // Convert PivotConfig to API format
    const pivotParam = pivot
      ? {
          rowKey: pivot.rowKeys || [],
          columnKey: pivot.columnKeys || [],
          valueColumn: pivot.valueKeys || "_value",
        }
      : undefined;

    const columns = await QueryAPI.getRenameableColumns(
      bucket,
      measurement,
      timeStart,
      timeEnd,
      pivotParam,
    );
    return Array.isArray(columns) ? columns : [];
  } catch (error) {
    console.error("Error fetching renameable columns:", error);
    return [];
  }
}
