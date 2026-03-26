// frontend/app/components/QueryBuilder/types.ts
export type LogicalOperator = "AND" | "OR";

export type FilterOperator =
  | "=="
  | "!="
  | ">"
  | ">="
  | "<"
  | "<="
  | "contains"
  | "startsWith"
  | "in"
  | "=~"
  | "!~";

export type FilterClause = {
  id: string;
  field: string;
  op: FilterOperator;
  value: string;
  order?: number;
};

export type FilterGroup = {
  id: string;
  logic: LogicalOperator;
  internalLogic?: LogicalOperator;
  rows: FilterClause[];
  groups?: FilterGroup[];
  isFilterGroup?: boolean;
  order?: number;
};

export type TimeRange =
  | {kind: "relative"; value: "-30m" | "-1h" | "-12h" | "-2d" | "-7d" | "-30d" | "-90d" | "-6mo"}
  | {kind: "absolute"; from: string; to?: string};

export type CalculationFn = "mean" | "sum" | "min" | "max" | "count" | "difference";

export type Calculation = {
  fn: CalculationFn;
  columns?: string[];
  keepFirst?: boolean;
  nonNegative?: boolean;
  initialZero?: boolean;
};

export type ViewType = "table" | "graph" | "flux";

export type PanelType =
  | "timeseries"
  | "heatmap"
  | "histogram"
  | "stat"
  | "gauge"
  | "bargauge"
  | "barchart";

export type TagClause = {
  id: string;
  field: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "contains" | "startsWith" | "in" | "=~" | "!~";
  value: string;
  order?: number;
};

export type TagGroup = {
  id: string;
  logic: LogicalOperator;
  internalLogic?: LogicalOperator;
  rows: TagClause[];
  groups?: TagGroup[];
  isTagGroup?: boolean;
  isFilterGroup?: boolean; // Add for compatibility with TagSelector
  order?: number;
};

export type PivotConfig = {
  rowKeys: string[];
  columnKeys: string[];
  valueKeys: string;
  timeTag: string;
  fieldTag: string;
  valueField: string;
};

export type TagCondition = {
  type: "tag-cond";
  tagKey: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "=~" | "!~";
  tagValue: string;
};

export type TagFilterGroup = {
  type: "tag-group";
  op: LogicalOperator;
  items: (TagCondition | TagFilterGroup)[];
};

export type QueryState = {
  bucket: string;
  measurement: string;
  fields: TagGroup[] | string[]; // Support both old and new structure
  filters: FilterGroup[];
  calculation?: Calculation;
  time: TimeRange;
  limit?: number;
  tagFilters?: TagFilterGroup;
  tags?: TagGroup[]; // For TagSelector component
  rename?: Record<string, string>;
  groupBy?: string[];
  // Union operation support
  subQueries?: SubQueryState[];
  operation?: "union";
  pivot?: PivotConfig;
};

export type SubQueryState = {
  id: string;
  title: string;
  bucket: string;
  measurement: string;
  fields: TagGroup[] | string[]; // Support both old and new structure
  filters: FilterGroup[];
  groupBy: string[];
  calculation?: Calculation;
  time: TimeRange;
  limit?: number;
  viewType: ViewType;
  panelType?: PanelType; // Panel type for graph views
  tagFilters?: TagFilterGroup;
  tags?: TagGroup[]; // For TagSelector component
  rename?: Record<string, string>;
  pivot?: PivotConfig;
};

export type QueryBuilderState = {
  subQueries: SubQueryState[];
  unionOperator: "union" | "join" | null;
};

/**
 * Query Parameters - Complete state for saving/loading queries
 *
 * This structure is saved to the backend and restored when loading queries.
 * Changes to `query` trigger "unsaved" state. Changes to `ui` do not.
 */
export type QueryParameters = {
  /** Query configuration - changing these marks query as unsaved */
  query: {
    subQueries: SubQueryState[];
  };

  /** Last execution results - generated when user clicks "Run" */
  lastRun?: {
    fluxCode: string;
    timestamp: string;
    timeRange: TimeRange;
    panels: {
      tableUrl: string;
      graphUrl: string;
      graphPanelType: PanelType;
    };
  };

  /** UI preferences - changing these does NOT mark query as unsaved */
  ui: {
    viewType: ViewType;
    panelType: PanelType;
  };
};
