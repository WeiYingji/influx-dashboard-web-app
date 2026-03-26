import type {QueryDTO} from "~/lib/api/types";
import type {PanelType, QueryParameters, TimeRange, ViewType} from "../QueryBuilder/types";

const VIEW_TYPES: readonly ViewType[] = ["table", "graph", "flux"];
const PANEL_TYPES: readonly PanelType[] = [
  "timeseries",
  "heatmap",
  "histogram",
  "stat",
  "gauge",
  "bargauge",
  "barchart",
];

type RelativeTimeRange = Extract<TimeRange, {kind: "relative"}>;
type AbsoluteTimeRange = Extract<TimeRange, {kind: "absolute"}>;
type PersistedLastRun = NonNullable<QueryParameters["lastRun"]>;
type RawLastRun = NonNullable<RawQueryParams["lastRun"]>;

const RELATIVE_TIME_VALUES = new Set<RelativeTimeRange["value"]>([
  "-30m",
  "-1h",
  "-12h",
  "-2d",
  "-7d",
  "-30d",
  "-90d",
  "-6mo",
]);

const isRelativeTimeRange = (value: unknown): value is RelativeTimeRange => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<RelativeTimeRange>;
  return (
    candidate.kind === "relative" &&
    typeof candidate.value === "string" &&
    RELATIVE_TIME_VALUES.has(candidate.value as RelativeTimeRange["value"])
  );
};

const isAbsoluteTimeRange = (value: unknown): value is AbsoluteTimeRange => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AbsoluteTimeRange>;
  return (
    candidate.kind === "absolute" &&
    typeof candidate.from === "string" &&
    (typeof candidate.to === "string" || candidate.to === undefined)
  );
};

const isTimeRange = (value: unknown): value is TimeRange =>
  isRelativeTimeRange(value) || isAbsoluteTimeRange(value);

const DEFAULT_TIME_RANGE: RelativeTimeRange = {kind: "relative", value: "-1h"};

type RawQueryParams = {
  query?: {
    subQueries?: unknown;
  };
  lastRun?: {
    fluxCode?: unknown;
    timestamp?: unknown;
    timeRange?: PersistedLastRun["timeRange"];
    panels?: {
      tableUrl?: unknown;
      graphUrl?: unknown;
      graphPanelType?: unknown;
    };
  };
  ui?: {
    viewType?: unknown;
    panelType?: unknown;
  };
};

export const PLACEHOLDER_FLUX_MESSAGES = new Set<string>([
  "// Configure your query and click 'Run' to generate Flux code",
  "// Click 'Run' or 'Union' to execute query",
  "// failed to build flux",
  "// All subqueries need bucket and measurement for union",
  "// (empty)",
]);

const isViewType = (value: unknown): value is ViewType =>
  typeof value === "string" && VIEW_TYPES.includes(value as ViewType);

const isPanelType = (value: unknown): value is PanelType =>
  typeof value === "string" && PANEL_TYPES.includes(value as PanelType);

export const parseQueryParams = (
  rawParams: Record<string, unknown> | null | undefined,
): QueryParameters | undefined => {
  if (!rawParams || typeof rawParams !== "object") {
    return undefined;
  }

  const raw = rawParams as RawQueryParams;

  // Check if we have the required query.subQueries
  if (
    !raw.query?.subQueries ||
    !Array.isArray(raw.query.subQueries) ||
    raw.query.subQueries.length === 0
  ) {
    return undefined;
  }

  // Parse lastRun if it exists
  let lastRun: QueryParameters["lastRun"] | undefined;
  if (raw.lastRun && typeof raw.lastRun === "object") {
    const lr = raw.lastRun as RawLastRun;
    const panels = lr.panels;

    if (
      typeof lr.fluxCode === "string" &&
      panels &&
      typeof panels === "object" &&
      typeof panels.tableUrl === "string" &&
      typeof panels.graphUrl === "string"
    ) {
      const graphPanelTypeValue = (panels as {graphPanelType?: unknown}).graphPanelType;
      const rawTimeRange = (lr as {timeRange?: unknown}).timeRange;
      const timeRange = isTimeRange(rawTimeRange) ? rawTimeRange : DEFAULT_TIME_RANGE;
      lastRun = {
        fluxCode: lr.fluxCode,
        timestamp: typeof lr.timestamp === "string" ? lr.timestamp : new Date().toISOString(),
        timeRange,
        panels: {
          tableUrl: panels.tableUrl,
          graphUrl: panels.graphUrl,
          graphPanelType: isPanelType(graphPanelTypeValue)
            ? (graphPanelTypeValue as PanelType)
            : "timeseries",
        },
      };
    }
  }

  // Parse UI preferences
  const ui = raw.ui;
  const viewType = isViewType(ui?.viewType) ? ui.viewType : "table";
  const panelType = isPanelType(ui?.panelType) ? ui.panelType : "timeseries";

  return {
    query: {
      subQueries: raw.query.subQueries,
    },
    lastRun,
    ui: {
      viewType,
      panelType,
    },
  };
};

export const cloneQueryParams = (params?: QueryParameters): QueryParameters | undefined =>
  params ? JSON.parse(JSON.stringify(params)) : undefined;

/**
 * Compare query parameters for equality
 * Only compares the `query` part - changes to UI preferences don't count as "unsaved"
 */
export const areParamsEqual = (a?: QueryParameters, b?: QueryParameters): boolean => {
  const sortObjectKeys = (obj: unknown): unknown => {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(sortObjectKeys);

    const record = obj as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    Object.keys(record)
      .sort()
      .forEach((key) => {
        sorted[key] = sortObjectKeys(record[key]);
      });
    return sorted;
  };

  const stringify = (params?: QueryParameters) =>
    params
      ? JSON.stringify(sortObjectKeys(params.query), (_key, value) =>
          value === undefined ? null : value,
        )
      : "undefined";

  return stringify(a) === stringify(b);
};

export interface QueryState {
  id: string;
  title: string;
  savedTitle: string;
  createdAt: Date;
  isNew?: boolean;
  isDirty: boolean;
  params?: QueryParameters;
  savedParams?: QueryParameters;
}

export const hasUnsavedChanges = (query: QueryState): boolean => {
  if (query.isNew) return true;
  if (query.title !== query.savedTitle) return true;
  if (!areParamsEqual(query.params, query.savedParams)) return true;
  return false;
};

export const createTemporaryQueryState = (id: string, name: string): QueryState => ({
  id,
  title: name,
  savedTitle: name,
  createdAt: new Date(),
  isNew: true,
  isDirty: true,
  params: undefined,
  savedParams: undefined,
});

export const mapQueryDtoToState = (
  dto: QueryDTO,
  timestampField: "createdAt" | "updatedAt" = "createdAt",
): QueryState => {
  const parsedParams = parseQueryParams(dto.params);
  const paramsClone = cloneQueryParams(parsedParams);
  const savedParamsClone = cloneQueryParams(paramsClone);

  return {
    id: dto.id,
    title: dto.name,
    savedTitle: dto.name,
    createdAt: new Date(dto[timestampField]),
    params: paramsClone,
    savedParams: savedParamsClone,
    isNew: false,
    isDirty: false,
  };
};

export const isPlaceholderFluxCode = (fluxCode: string): boolean =>
  fluxCode.trim().length === 0 || PLACEHOLDER_FLUX_MESSAGES.has(fluxCode.trim());
