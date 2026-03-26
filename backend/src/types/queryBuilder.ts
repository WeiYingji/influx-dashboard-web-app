export type CmpOp = '==' | '!=' | '>' | '>=' | '<' | '<=' | '=~' | '!~';
export type LogicOp = 'AND' | 'OR';

export type TimeRange = {
  start: string; // relative ('-1h') or RFC3339
  end?: string | null; // null/omitted => now()
};

export type CalculationFn = 'mean' | 'sum' | 'min' | 'max' | 'count' | 'difference';

export type Calculation = {
  fn: CalculationFn;
  columns?: string[];
  keepFirst?: boolean;
  nonNegative?: boolean;
  initialZero?: boolean;
};

export type FieldNameSelector = {
  include?: string[]; // filters on r._field
  exclude?: string[]; // inverted filter on r._field
};

export type Cond = {
  type: 'cond';
  field: string; // field name (e.g., 'temperature')
  op: CmpOp;
  value: number | string | boolean; // For '=~'/'!~' use regex literal string '/.../'
};

export type Group = {
  type: 'group';
  op: LogicOp;
  items: Array<Cond | Group>; // boolean tree
};

export type TagCond = {
  type: 'tag-cond';
  tagKey: string;
  op: CmpOp;
  tagValue: string;
};

export type TagGroup = {
  type: 'tag-group';
  op: LogicOp;
  items: Array<TagCond | TagGroup>;
};

export type BuildQueryRequest = BuildSubQueryRequest & {
  subQueries?: BuildSubQueryRequest[];
  operation?: 'union';
};

export type BuildSubQueryRequest = {
  bucket: string; // one support one bucket
  measurements?: string[]; // optional but recommended
  timeRange: TimeRange;
  fieldNames?: FieldNameSelector;
  filters?: Group; // boolean tree on field values
  tagFilters?: TagGroup;
  calculation?: Calculation;
  rename?: RenameParams;
  pivot?: PivotParams;
};

export type FieldsQueryParams = {
  bucket: string; // one support one bucket
  measurements?: string[]; // optional but recommended
  timeRange: TimeRange;
};

export type TagKeysQueryParams = {
  bucket: string; // one support one bucket
  measurements?: string[]; // optional but recommended
  timeRange: TimeRange;
  include_internal?: boolean; // internal tags such as _field, _value, _start
};

export type TagValuesQueryParams = {
  bucket: string; // one support one bucket
  tagKey: string;
  measurements?: string[]; // optional but recommended
  timeRange: TimeRange;
};

export type BuildQueryResponse = {
  fluxQuery: string;
};

export type RenameParams = {
  columns: Record<string, string>;
};

export type PivotParams = {
  rowKey: string[];
  columnKey: string[];
  valueColumn: string;
};

export type RenameColumnsQueryParams = {
  bucket: string;
  measurements?: string[];
  timeRange: TimeRange;
  pivot?: PivotParams;
};

export type RenameColumnsResponse = {
  columns: string[];
};
