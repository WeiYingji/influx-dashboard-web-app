// API Request/Response Types

// Auth Types
export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  code: number;
  message: string;
  data: {
    token: string;
    user: {
      id: string;
      influxUserId: string;
      influxUserName: string;
      defaultOrg: {
        orgId: string;
        orgName: string;
      };
    };
  };
}

export interface User {
  id: string;
  influxUserId: string;
  influxUserName: string;
  defaultOrg: {
    orgId: string;
    orgName: string;
  };
}

// API Error Types
export interface ApiError {
  message: string;
  status: number;
  details?: unknown;
}

// Generic API Response
export interface ApiResponse<T = unknown> {
  data: T;
  message?: string;
  status: string;
}

// Folder API Types (matching backend DTOs)
export interface QueryDTO {
  id: string;
  name: string;
  description: string | null;
  sql: string;
  params: Record<string, unknown>;
  folderId: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderNodeDTO {
  id: string;
  name: string;
  isRoot: boolean;
  parentId: string | null;
  sortOrder: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  children: FolderNodeDTO[];
  queries: QueryDTO[];
}

export interface FolderDTO {
  id: string;
  name: string;
  isRoot: boolean;
  parentId: string | null;
  sortOrder: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderChildrenResponse {
  folder: FolderDTO;
  children: FolderNodeDTO[];
  queries: QueryDTO[];
}

// Folder Request Types
export interface CreateFolderRequest {
  name: string;
  parentId?: string | null;
  sortOrder?: number;
}

export interface UpdateFolderRequest {
  name?: string;
  sortOrder?: number;
}

export interface MoveFolderRequest {
  newParentId: string;
}

// Query Request Types
export interface CreateQueryRequest {
  name: string;
  description?: string | null;
  sql: string;
  params?: Record<string, unknown>;
}

export interface UpdateQueryRequest {
  name?: string;
  description?: string | null;
  sql?: string;
  params?: Record<string, unknown>;
}

export interface MoveQueryRequest {
  newFolderId: string;
}

// Query Builder Types (matching backend schema)
export interface BuildQueryRequest {
  bucket: string;
  timeRange: {
    start: string;
    end?: string;
  };
  measurements?: string[];
  fieldNames?: {
    include?: string[];
    exclude?: string[];
  };
  filters?: FilterGroup;
  tagFilters?: TagFilterGroup;
  rename?: {
    columns?: Record<string, string>;
  };
  calculation?: {
    fn: "mean" | "sum" | "min" | "max" | "count" | "difference";
    columns?: string[];
    keepFirst?: boolean;
    nonNegative?: boolean;
    initialZero?: boolean;
  };
  subQueries?: BuildQueryRequest[];
  operation?: "union";
  [key: string]: unknown;
}

export interface FilterGroup {
  type: "group";
  op: "AND" | "OR";
  items: (FilterCondition | FilterGroup)[];
}

export interface FilterCondition {
  type: "cond";
  field: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "=~" | "!~";
  value: string | number | boolean;
}

export interface TagFilterGroup {
  type: "tag-group";
  op: "AND" | "OR";
  items: (TagCondition | TagFilterGroup)[];
}

export interface TagCondition {
  type: "tag-cond";
  tagKey: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "=~" | "!~";
  tagValue: string;
}

// Query Execution Types
export interface ExecuteQueryRequest {
  fluxQuery: string;
  panelType?:
    | "timeseries"
    | "graph"
    | "heatmap"
    | "histogram"
    | "stat"
    | "gauge"
    | "bargauge"
    | "barchart"
    | "table";
}

export interface ExecuteQueryResponse {
  success: boolean;
  embedUrl?: string;
  dashboardUid?: string;
  panelId?: number;
  panelType?: string;
  query?: string;
  message?: string;
  timestamp?: string;
}

// Field and Tag Types
export interface FieldInfo {
  field: string;
  type: "float" | "int" | "string" | "bool";
  operators: string[];
}

export interface TagValuesResponse {
  key: string;
  values: string[];
}
