// Allowed Flux data types
export type FluxDataType = 'float' | 'int' | 'string' | 'bool' | 'unknown';

// Comparison operators supported
export type Operator = '<' | '<=' | '>' | '>=' | '==' | '!=' | '=~' | '!~';

// Single field metadata
export interface FieldInfo {
  field: string;
  type: FluxDataType;
  operators: Operator[];
}

// API response shape
export interface FieldsResponse {
  fields: FieldInfo[];
}

export interface TagValuesResponse {
  key: string;
  values: string[];
}
export interface TagKeysResponse {
  tags: string[];
}

// Flux row returned by Influx
export interface FluxRow {
  _field: string;
  _value: unknown;
}

export interface FluxBucketSchemaRow {
  result: '_result';
  table: number;
  name: string;
  id: string;
  organizationID: string;
  retentionPolicy: string;
  retentionPeriod: number;
}

export interface FluxMeasurementSchemaRow {
  result: string;
  table: number;
  _value: string;
}

export interface FluxTagSchemaRow {
  result: string;
  table: number;
  _value: string;
}
