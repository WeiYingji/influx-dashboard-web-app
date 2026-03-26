import {
  BuildQueryRequest,
  BuildQueryResponse,
  BuildSubQueryRequest,
  Calculation,
  CalculationFn,
  CmpOp,
  Cond,
  FieldsQueryParams,
  Group,
  PivotParams,
  RenameColumnsQueryParams,
  RenameColumnsResponse,
  RenameParams,
  TagCond,
  TagGroup,
  TagKeysQueryParams,
  TagValuesQueryParams,
} from '..//types/queryBuilder';
import { getFieldsAndTypes, getTags } from './influx.service';

const REGEX_OPS = new Set<CmpOp>(['=~', '!~']);
const SIMPLE_CALCULATION_TO_FLUX: Partial<Record<CalculationFn, string>> = {
  mean: '|> mean()',
  sum: '|> sum()',
  min: '|> min()',
  max: '|> max()',
  count: '|> count()',
};

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

function normalizeRegexLiteral(input: string): string {
  // If it already looks like /pattern/flags, keep it
  if (/^\/.*\/[a-zA-Z]*$/.test(input)) return input;

  // If it starts with '/' but has no closing '/', add one
  if (input.startsWith('/') && !/\/[a-zA-Z]*$/.test(input)) return input + '/';

  // Otherwise wrap it as a literal with no flags
  return `/${input}/`;
}

function emitValue(c: Cond): string {
  if (REGEX_OPS.has(c.op)) {
    // Ensure a proper /.../flags literal is emitted, unquoted
    return normalizeRegexLiteral(String(c.value));
  }
  if (typeof c.value === 'string') return `"${esc(c.value)}"`;
  return String(c.value); // number | boolean
}

function emitCond(c: Cond): string {
  return `(r._field == "${esc(c.field)}" and r._value ${c.op} ${emitValue(c)})`;
}

function emitGroup(g: Group): string {
  const joiner = ` ${g.op.toLowerCase()} `;
  return `(${g.items
    .map((it) => ('type' in it && it.type === 'cond' ? emitCond(it) : emitGroup(it as Group)))
    .join(joiner)})`;
}

function emitTagCond(tc: TagCond): string {
  // Always treat tag value as string in Flux
  if (REGEX_OPS.has(tc.op)) {
    return `r["${esc(tc.tagKey)}"] ${tc.op} ${normalizeRegexLiteral(String(tc.tagValue))}`;
  }
  return `r["${esc(tc.tagKey)}"] ${tc.op} "${esc(String(tc.tagValue))}"`;
}

function emitTagGroup(g: TagGroup): string {
  const joiner = ` ${g.op.toLowerCase()} `;
  return `(${g.items
    .map((it) =>
      it.type === 'tag-cond' ? emitTagCond(it as TagCond) : emitTagGroup(it as TagGroup),
    )
    .join(joiner)})`;
}

export function buildFieldQuery(params: FieldsQueryParams): BuildQueryResponse {
  const { bucket, measurements, timeRange } = params;

  const lines: string[] = [];

  lines.push(`from(bucket: "${esc(bucket)}")`);

  const stop = timeRange.end ? `, stop: ${timeRange.end}` : '';
  lines.push(` |> range(start: ${timeRange.start}${stop})`);

  if (measurements?.length) {
    const mExpr = measurements.map((m) => `r._measurement == "${esc(m)}"`).join(' or ');
    lines.push(` |> filter(fn: (r) => ${mExpr})`);
  }

  lines.push(' |> group(columns: ["_field"])');
  lines.push(' |> first()');

  return { fluxQuery: lines.join('\n') };
}

export function buildMeasurementsQuery(bucket: string): BuildQueryResponse {
  return {
    fluxQuery: [
      'import "influxdata/influxdb/schema"',
      'import "strings"',
      `schema.measurements(bucket: "${bucket}")`,
      '  |> filter(fn: (r) => not strings.hasPrefix(v: r._value, prefix: "_"))',
    ].join('\n'),
  };
}

export function buildTagKeysQuery(params: TagKeysQueryParams): BuildQueryResponse {
  const { bucket, measurements, timeRange, include_internal } = params;
  const stop = timeRange.end ? `, stop: ${timeRange.end}` : '';
  const pred = measurements?.length
    ? `, predicate: (r) => ${measurements.map((m) => `r._measurement == "${esc(m)}"`).join(' or ')}`
    : '';

  const flux = [
    `import "influxdata/influxdb/schema"`,
    `import "strings"`,
    `schema.tagKeys(bucket: "${esc(bucket)}"${pred}, start: ${timeRange.start}${stop})`,
    // Exclude internal tags starting with '_'
    include_internal
      ? null
      : `  |> filter(fn: (r) => not strings.hasPrefix(v: r._value, prefix: "_"))`,
  ].join('\n');

  return { fluxQuery: flux };
}

export function buildTagValuesQuery(params: TagValuesQueryParams): BuildQueryResponse {
  const { bucket, measurements, timeRange, tagKey } = params;
  const stop = timeRange.end ? `, stop: ${timeRange.end}` : '';
  const pred = measurements?.length
    ? `, predicate: (r) => ${measurements.map((m) => `r._measurement == "${esc(m)}"`).join(' or ')}`
    : '';

  const flux = [
    `import "influxdata/influxdb/schema"`,
    `schema.tagValues(bucket: "${esc(bucket)}", tag: "${esc(tagKey)}"${pred}, start: ${
      timeRange.start
    }${stop})`,
  ].join('\n');

  return { fluxQuery: flux };
}

function buildSinglePipeline(req: BuildSubQueryRequest): string {
  const { bucket, measurements, timeRange, fieldNames, tagFilters, filters, rename, pivot } = req;

  const lines: string[] = [];
  lines.push(`from(bucket: "${esc(bucket)}")`);

  const stop = timeRange.end ? `, stop: ${timeRange.end}` : '';
  lines.push(` |> range(start: ${timeRange.start}${stop})`);

  if (measurements?.length) {
    const mExpr = measurements.map((m) => `r._measurement == "${esc(m)}"`).join(' or ');
    lines.push(` |> filter(fn: (r) => ${mExpr})`);
  }

  if (tagFilters) {
    lines.push(` |> filter(fn: (r) => ${emitTagGroup(tagFilters)})`);
  }

  if (fieldNames?.include?.length) {
    const inc = fieldNames.include.map((f) => `r._field == "${esc(f)}"`).join(' or ');
    lines.push(` |> filter(fn: (r) => (${inc}))`);
  }

  if (fieldNames?.exclude?.length) {
    const exc = fieldNames.exclude.map((f) => `r._field == "${esc(f)}"`).join(' or ');
    lines.push(` |> filter(fn: (r) => not (${exc}))`);
  }

  if (filters) {
    lines.push(` |> filter(fn: (r) => ${emitGroup(filters)})`);
  }

  if (pivot) {
    lines.push(buildPivotStep(pivot));
  }

  if (rename) {
    lines.push(buildRenameStep(rename));
  }

  if (req.calculation?.fn) {
    const calcStep = buildCalculationStep(req);
    if (calcStep) {
      lines.push(` ${calcStep}`);
    }
  }

  return lines.join('\n');
}

function buildRenameStep(rename: RenameParams): string {
  const args: string[] = [];

  if (rename.columns && Object.keys(rename.columns).length) {
    const mapped = Object.entries(rename.columns)
      .map(([from, to]) => `"${esc(from)}": "${esc(to)}"`)
      .join(', ');
    args.push(`columns: {${mapped}}`);
  }

  return ` |> rename(${args.join(', ')})`;
}

function buildPivotStep(pivot: PivotParams): string {
  const { rowKey, columnKey, valueColumn } = pivot;

  const parts: string[] = [];

  if (rowKey.length) {
    const rows = rowKey.map((key) => `"${esc(key)}"`).join(', ');
    parts.push(`rowKey: [${rows}]`);
  }

  if (columnKey.length) {
    const cols = columnKey.map((key) => `"${esc(key)}"`).join(', ');
    parts.push(`columnKey: [${cols}]`);
  }

  if (valueColumn) {
    parts.push(`valueColumn: "${esc(valueColumn)}"`);
  }

  return ` |> pivot(${parts.join(', ')})`;
}

function buildCalculationStep(req: BuildSubQueryRequest): string | null {
  const calc = req.calculation;
  if (!calc) return null;

  if (calc.fn === 'difference') {
    return buildDifferenceStep(req);
  }

  const simple = SIMPLE_CALCULATION_TO_FLUX[calc.fn];
  return simple ?? null;
}

function buildDifferenceStep(req: BuildSubQueryRequest): string {
  const calc = req.calculation as Calculation;

  const resolvedColumns = resolveDifferenceColumns(req);
  if (resolvedColumns && resolvedColumns.length && (!calc.columns || calc.columns.length === 0)) {
    calc.columns = [...resolvedColumns];
  }

  const args: string[] = [];
  const columnsForFlux = calc.columns && calc.columns.length ? calc.columns : resolvedColumns;

  if (columnsForFlux && columnsForFlux.length) {
    const cols = columnsForFlux.map((col) => `"${esc(col)}"`).join(', ');
    args.push(`columns: [${cols}]`);
  }

  if (typeof calc.keepFirst === 'boolean') {
    args.push(`keepFirst: ${calc.keepFirst}`);
  }

  if (typeof calc.nonNegative === 'boolean') {
    args.push(`nonNegative: ${calc.nonNegative}`);
  }

  if (typeof calc.initialZero === 'boolean') {
    args.push(`initialZero: ${calc.initialZero}`);
  }

  if (!args.length) {
    return '|> difference()';
  }

  return `|> difference(${args.join(', ')})`;
}

function resolveDifferenceColumns(req: BuildSubQueryRequest): string[] | undefined {
  const calc = req.calculation;
  if (calc?.columns && calc.columns.length) {
    return [...calc.columns];
  }

  if (!req.pivot) {
    return undefined;
  }

  const includes = req.fieldNames?.include;
  if (includes && includes.length) {
    return includes.map((field) => req.rename?.columns?.[field] ?? field);
  }

  return undefined;
}

export function buildFluxQuery(req: BuildQueryRequest): BuildQueryResponse {
  if (req.operation === 'union' && req.subQueries?.length) {
    const vars: string[] = [];
    const body: string[] = [];
    const allSubqueries = structuredClone(req.subQueries);
    allSubqueries.unshift(req);

    allSubqueries.forEach((sq, i) => {
      const varName = `q${i}`;
      vars.push(varName);
      const pipeline = buildSinglePipeline(sq);
      body.push(`${varName} =\n${pipeline}`);
    });

    const fluxQuery = [...body, `union(tables: [${vars.join(', ')}])`].join('\n\n');

    return { fluxQuery };
  }

  return { fluxQuery: buildSinglePipeline(req) };
}

export async function getRenameableColumns(
  params: RenameColumnsQueryParams,
): Promise<RenameColumnsResponse> {
  const { bucket, measurements, timeRange, pivot } = params;

  const columns: string[] = [];

  // Always include builtin columns
  const builtins = ['_start', '_stop', '_time', '_value', '_field', '_measurement'];
  columns.push(...builtins);

  // Always include tag keys as they remain as columns after pivot
  const { fluxQuery: tagKeysQuery } = buildTagKeysQuery({
    bucket,
    measurements,
    timeRange,
    include_internal: false,
  });
  const { tags } = await getTags(tagKeysQuery);
  columns.push(...tags);

  // If pivot.columnKey includes "_field", the field names become additional columns
  if (pivot?.columnKey?.includes('_field')) {
    // Fetch all fields from InfluxDB - these become columns after pivot
    const { fluxQuery } = buildFieldQuery({ bucket, measurements, timeRange });
    const { fields } = await getFieldsAndTypes(fluxQuery);
    columns.push(...fields.map((f) => f.field));
  }

  return { columns };
}
