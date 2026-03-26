// src/validators/query.validator.ts
import {
  BuildQueryRequest,
  Cond,
  Group,
  CmpOp,
  LogicOp,
  TagCond,
  TagGroup,
  PivotParams,
  RenameParams,
  Calculation,
} from '../types/queryBuilder';

const CMP_OPS: ReadonlySet<CmpOp> = new Set(['==', '!=', '>', '>=', '<', '<=', '=~', '!~']);
const LOGIC_OPS: ReadonlySet<LogicOp> = new Set(['AND', 'OR']);
const REGEX_OPS: ReadonlySet<CmpOp> = new Set(['=~', '!~']);
const NUMERIC_OPS: ReadonlySet<CmpOp> = new Set(['>', '>=', '<', '<=']);
const CALCULATION_FNS: ReadonlySet<Calculation['fn']> = new Set([
  'mean',
  'sum',
  'min',
  'max',
  'count',
  'difference',
]);

export type ValidationResult = { ok: true } | { ok: false; error: string; path?: string };

export function validateBuildQueryRequest(body: unknown): ValidationResult {
  const b = body as BuildQueryRequest;

  const res = validateBuildSubQueryRequest(b);
  if (!res.ok) return res;

  if (b.subQueries?.length) {
    for (let i = 0; i < b.subQueries.length; i++) {
      const res = validateBuildSubQueryRequest(b.subQueries[i]);
      if (!res.ok) {
        return fail(res.error, `subQueries[${i}]${res.path}`);
      }
    }
    // Only enforce operation if subQueries are provided
    if (b.operation !== 'union') {
      return fail('operation must be "union" when subQueries are provided', 'operation');
    }
  }

  return { ok: true };
}

export function validateBuildSubQueryRequest(body: unknown): ValidationResult {
  const b = body as BuildQueryRequest;

  // bucket
  if (b.bucket.length === 0 || !isString(b.bucket)) {
    return fail('bucket must be a strings', 'bucket');
  }

  // timeRange
  if (!b.timeRange || typeof b.timeRange.start !== 'string' || b.timeRange.start.trim() === '') {
    return fail('timeRange.start is required (relative like "-1h" or RFC3339)', 'timeRange.start');
  }
  if (b.timeRange.end != null && typeof b.timeRange.end !== 'string') {
    return fail('timeRange.end must be a string when provided', 'timeRange.end');
  }

  // measurements optional; treat empty array as unset and validate contents
  if (b.measurements != null) {
    if (!Array.isArray(b.measurements)) {
      return fail('measurements, if provided, must be an array of strings', 'measurements');
    }
    if (b.measurements.length === 0) {
      delete (b as any).measurements;
    } else if (!b.measurements.every(isString)) {
      return fail('measurements must contain only strings', 'measurements');
    }
  }

  // fieldNames
  if (b.fieldNames) {
    const fieldNames = b.fieldNames;
    if (isEmptyObject(fieldNames)) {
      delete (b as any).fieldNames;
    }

    const { include, exclude } = fieldNames;

    if (include !== undefined) {
      if (!Array.isArray(include) || !include.every(isString)) {
        return fail('fieldNames.include must be an array of strings', 'fieldNames.include');
      }
      if (include.length === 0) {
        delete fieldNames.include;
      }
    }

    if (exclude !== undefined) {
      if (!Array.isArray(exclude) || !exclude.every(isString)) {
        return fail('fieldNames.exclude must be an array of strings', 'fieldNames.exclude');
      }
      if (exclude.length === 0) {
        delete fieldNames.exclude;
      }
    }
  }

  // filters
  if (isEmptyObject(b.filters)) {
    delete (b as any).filters;
  } else if (b.filters) {
    const err = validateFiltersTree(b.filters, 'filters');
    if (err) return err;
  }

  const tagFilters = (b as any).tagFilters;
  if (isEmptyObject(tagFilters)) {
    delete (b as any).tagFilters;
  } else if (tagFilters) {
    const err = validateTagFiltersTree(tagFilters, 'tagFilters');
    if (err) return err;
  }

  const rename = (b as any).rename;
  if (isEmptyObject(rename) || isEmptyObject(rename?.columns ?? {})) {
    delete (b as any).rename;
  } else {
    const err = validateRename(rename, 'rename');
    if (err) return err;
  }

  const pivot = (b as any).pivot;
  if (isEmptyObject(pivot)) {
    delete (b as any).pivot;
  } else if (pivot) {
    const err = validatePivot(pivot, 'pivot');
    if (err) return err;
  }

  const calculation = (b as any).calculation;
  if (calculation === null || calculation === undefined) {
    if (calculation === null) {
      delete (b as any).calculation;
    }
  } else {
    const err = validateCalculation(calculation, 'calculation');
    if (err) return err;
  }

  return { ok: true };
}

// ---- internal helpers ----
function isString(x: unknown): x is string {
  return typeof x === 'string';
}

function fail(error: string, path?: string): ValidationResult {
  return { ok: false, error, path };
}

function isEmptyObject(value: unknown): value is Record<string, never> {
  return (
    value != null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value as Record<string, unknown>).length === 0
  );
}

function isPlainObject<T = Record<string, unknown>>(value: unknown): value is T {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function validateFiltersTree(node: unknown, path = 'filters'): ValidationResult | null {
  // group
  if (isGroup(node)) {
    if (!LOGIC_OPS.has(node.op))
      return fail(`op must be one of ${[...LOGIC_OPS].join(', ')}`, `${path}.op`);
    if (!Array.isArray(node.items) || node.items.length === 0)
      return fail('items must be a non-empty array', `${path}.items`);
    for (let i = 0; i < node.items.length; i++) {
      const child = validateFiltersTree(node.items[i], `${path}.items[${i}]`);
      if (child) return child;
    }
    return null;
  }

  // cond
  if (isCond(node)) {
    if (typeof node.field !== 'string' || node.field.trim() === '') {
      return fail('field must be a non-empty string', `${path}.field`);
    }
    if (!CMP_OPS.has(node.op)) {
      return fail(`op must be one of ${[...CMP_OPS].join(', ')}`, `${path}.op`);
    }

    if (NUMERIC_OPS.has(node.op)) {
      if (typeof node.value !== 'number' || Number.isNaN(node.value)) {
        return fail(`value must be a number for operator "${node.op}"`, `${path}.value`);
      }
    } else if (REGEX_OPS.has(node.op)) {
      if (typeof node.value !== 'string') {
        return fail(
          `value must be a regex literal string like "/pattern/" for operator "${node.op}"`,
          `${path}.value`,
        );
      }
      if (!/^\/.*\/[a-zA-Z]*$/.test(node.value)) {
        return fail(`value must be a regex literal like "/foo.*/"`, `${path}.value`);
      }
    } else {
      const t = typeof node.value;
      if (
        !['string', 'number', 'boolean'].includes(t) ||
        (t === 'number' && Number.isNaN(node.value as number))
      ) {
        return fail(
          `value must be string, number, or boolean for operator "${node.op}"`,
          `${path}.value`,
        );
      }
    }
    return null;
  }

  return fail('must be a group { op, items } or a cond { type:"cond", field, op, value }', path);
}

function validateCalculation(value: unknown, path: string): ValidationResult | null {
  if (!isPlainObject<Calculation>(value)) {
    return fail('calculation must be an object', path);
  }
  if (typeof value.fn !== 'string') {
    return fail('calculation.fn must be a string', `${path}.fn`);
  }
  if (!CALCULATION_FNS.has(value.fn)) {
    return fail(
      `calculation.fn must be one of ${[...CALCULATION_FNS].join(', ')}`,
      `${path}.fn`,
    );
  }
  if (value.columns !== undefined) {
    if (!Array.isArray(value.columns) || !value.columns.every((c) => typeof c === 'string')) {
      return fail('calculation.columns must be an array of strings', `${path}.columns`);
    }
    if (value.columns.length === 0) {
      delete (value as Record<string, unknown>).columns;
    }
  }

  for (const prop of ['keepFirst', 'nonNegative', 'initialZero'] as const) {
    const val = value[prop];
    if (val !== undefined && typeof val !== 'boolean') {
      return fail(`calculation.${prop} must be a boolean`, `${path}.${prop}`);
    }
  }
  return null;
}

function isGroup(x: any): x is Group {
  // accept { op, items } OR { type: 'group', op, items }
  return (
    x &&
    typeof x === 'object' &&
    Array.isArray(x.items) &&
    typeof x.op === 'string' &&
    (x.type === undefined || x.type === 'group')
  );
}

function isCond(x: any): x is Cond {
  return (
    x &&
    typeof x === 'object' &&
    x.type === 'cond' &&
    typeof x.field === 'string' &&
    typeof x.op === 'string' &&
    'value' in x
  );
}

// ---- tag filter helpers ----
function validateTagFiltersTree(node: unknown, path = 'tagFilters'): ValidationResult | null {
  if (isTagGroup(node)) {
    if (!LOGIC_OPS.has(node.op))
      return fail(`op must be one of ${[...LOGIC_OPS].join(', ')}`, `${path}.op`);
    if (!Array.isArray(node.items) || node.items.length === 0)
      return fail('items must be a non-empty array', `${path}.items`);
    for (let i = 0; i < node.items.length; i++) {
      const child = validateTagFiltersTree(node.items[i], `${path}.items[${i}]`);
      if (child) return child;
    }
    return null;
  }

  if (isTagCond(node)) {
    if (typeof node.tagKey !== 'string' || node.tagKey.trim() === '') {
      return fail('tagKey must be a non-empty string', `${path}.tagKey`);
    }
    if (!CMP_OPS.has(node.op)) {
      return fail(`op must be one of ${[...CMP_OPS].join(', ')}`, `${path}.op`);
    }
    // Tag value must always be string
    if (typeof node.tagValue !== 'string') {
      return fail('tagValue must be a string', `${path}.tagValue`);
    }
    // For regex ops, must be a regex literal
    if (REGEX_OPS.has(node.op) && !/^\/.*\/[a-zA-Z]*$/.test(node.tagValue)) {
      return fail(`tagValue must be a regex literal like "/foo.*/"`, `${path}.tagValue`);
    }
    return null;
  }

  return fail(
    'must be a tag-group { op, items } or a tag-cond { type:"tag-cond", tagKey, op, tagValue }',
    path,
  );
}

function validateRename(value: unknown, path: string): ValidationResult | null {
  if (!isPlainObject(value)) {
    return fail('rename must be an object', path);
  }
  const rename = value as RenameParams;
  const entries = Object.entries(rename.columns as Record<string, unknown>);

  const sanitized: Record<string, string> = {};
  for (const [from, to] of entries) {
    if (from.trim() === '') {
      return fail('rename.columns keys must be non-empty strings', `${path}.columns`);
    }
    if (typeof to !== 'string' || to.trim() === '') {
      return fail('rename.columns values must be non-empty strings', `${path}.columns[${from}]`);
    }
    sanitized[from] = to.trim();
  }
  rename.columns = sanitized;

  return null;
}

function validatePivot(value: unknown, path: string): ValidationResult | null {
  if (!isPlainObject(value)) {
    return fail('pivot must be an object', path);
  }

  const pivot = value as PivotParams;
  const { rowKey, columnKey, valueColumn } = pivot;

  if (!Array.isArray(rowKey) || rowKey.length === 0 || !rowKey.every(isString)) {
    return fail('pivot.rowKey must be a non-empty array of strings', `${path}.rowKey`);
  }

  if (!Array.isArray(columnKey) || columnKey.length === 0 || !columnKey.every(isString)) {
    return fail('pivot.columnKey must be a non-empty array of strings', `${path}.columnKey`);
  }

  if (typeof valueColumn !== 'string' || valueColumn.trim() === '') {
    return fail('pivot.valueColumn must be a non-empty string', `${path}.valueColumn`);
  }

  return null;
}

function isTagGroup(x: any): x is TagGroup {
  return (
    x &&
    typeof x === 'object' &&
    Array.isArray(x.items) &&
    typeof x.op === 'string' &&
    x.type === 'tag-group'
  );
}

function isTagCond(x: any): x is TagCond {
  return (
    x &&
    typeof x === 'object' &&
    x.type === 'tag-cond' &&
    typeof x.tagKey === 'string' &&
    typeof x.op === 'string' &&
    'tagValue' in x
  );
}
