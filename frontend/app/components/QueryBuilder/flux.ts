import type {Calculation, CalculationFn, QueryState} from "./types";

/** Minimal type aligned with FilterBuilder (for internal use in this file) */
type FilterClause = {
  id: string;
  field: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "contains" | "startsWith" | "in" | "=~" | "!~";
  value: string;
};
type FilterGroup = {
  id: string;
  logic: "AND" | "OR";
  clauses: FilterClause[];
};

/** Utility: safely convert unknown value to array */
const toArr = <T>(v: unknown, fallback: T[] = []): T[] =>
  Array.isArray(v) ? (v as T[]) : fallback;

/** Escape double quotes to avoid injection/syntax errors */
const esc = (s: unknown) => String(s ?? "").replace(/"/g, '\\"');

/** Single filter condition -> Flux fragment */
const clauseToFlux = (c: FilterClause): string | null => {
  if (!c || !c.field) return null;
  const f = `r["${esc(c.field)}"]`;

  switch (c.op) {
    case "==":
      return `${f} == "${esc(c.value)}"`;
    case "!=":
      return `${f} != "${esc(c.value)}"`;
    case ">":
      return `${f} > "${esc(c.value)}"`;
    case ">=":
      return `${f} >= "${esc(c.value)}"`;
    case "<":
      return `${f} < "${esc(c.value)}"`;
    case "<=":
      return `${f} <= "${esc(c.value)}"`;
    case "=~":
      return `${f} =~ ${c.value}`;
    case "!~":
      return `${f} !~ ${c.value}`;
    case "contains":
      return `contains(value: ${f}, set: ["${esc(c.value)}"])`;
    case "startsWith":
      return `strings.hasPrefix(v: ${f}, prefix: "${esc(c.value)}")`;
    case "in": {
      const set = String(c.value ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => `"${esc(x)}"`);
      if (!set.length) return null;
      return `contains(value: ${f}, set: [${set.join(", ")}])`;
    }
    default:
      return null;
  }
};

const SIMPLE_CALC_TO_FLUX: Partial<Record<CalculationFn, string>> = {
  mean: `|> mean()`,
  sum: `|> sum()`,
  min: `|> min()`,
  max: `|> max()`,
  count: `|> count()`,
};

const formatDifferenceArgs = (calculation: Calculation): string => {
  const args: string[] = [];

  if (Array.isArray(calculation.columns) && calculation.columns.length > 0) {
    const cols = calculation.columns.map((col) => `"${esc(col)}"`).join(", ");
    args.push(`columns: [${cols}]`);
  }

  if (typeof calculation.keepFirst === "boolean") {
    args.push(`keepFirst: ${calculation.keepFirst}`);
  }

  if (typeof calculation.nonNegative === "boolean") {
    args.push(`nonNegative: ${calculation.nonNegative}`);
  }

  if (typeof calculation.initialZero === "boolean") {
    args.push(`initialZero: ${calculation.initialZero}`);
  }

  if (!args.length) {
    return "|> difference()";
  }

  return `|> difference(${args.join(", ")})`;
};

function calculationToFlux(calculation?: Calculation): string | null {
  if (!calculation) return null;

  if (calculation.fn === "difference") {
    return formatDifferenceArgs(calculation);
  }

  return SIMPLE_CALC_TO_FLUX[calculation.fn] ?? null;
}

/** Entry point: generate Flux text based on state */
export function buildFlux(state: QueryState): string {
  const bucket = state?.bucket ?? "";
  if (!bucket) return "// pick a bucket";

  const measurement = state?.measurement ?? "";
  const fields = toArr<string>(state?.fields);
  const filters = toArr<FilterGroup>(state?.filters);
  const limit = typeof state?.limit === "number" ? state.limit : 1000;

  const lines: string[] = [];
  lines.push(`from(bucket: "${esc(bucket)}")`);

  // Time range
  if (state?.time?.kind === "relative") {
    lines.push(`|> range(start: ${state.time.value})`);
  } else if (state?.time?.kind === "absolute" && state.time.from && state.time.to) {
    lines.push(
      `|> range(start: ${JSON.stringify(state.time.from)}, stop: ${JSON.stringify(state.time.to)})`,
    );
  } else {
    lines.push(`|> range(start: -30d)`);
  }

  // measurement
  if (measurement) {
    lines.push(`|> filter(fn: (r) => r._measurement == "${esc(measurement)}")`);
  }

  // Select _field
  if (fields.length) {
    const orExpr = fields.map((f) => `r._field == "${esc(f)}"`).join(" or ");
    lines.push(`|> filter(fn: (r) => ${orExpr})`);
  }

  // Filter groups
  if (filters.length) {
    filters.forEach((g) => {
      const clauses = toArr<FilterClause>(g?.clauses)
        .map(clauseToFlux)
        .filter((x): x is string => Boolean(x));
      if (clauses.length) {
        const joiner = (g?.logic ?? "AND") === "OR" ? " or " : " and ";
        lines.push(`|> filter(fn: (r) => ${clauses.join(joiner)})`);
      }
    });
  }

  const calculationFlux = calculationToFlux(state.calculation);
  if (calculationFlux) {
    lines.push(calculationFlux);
  }

  // Row limit
  if (limit && limit > 0) {
    lines.push(`|> limit(n: ${limit})`);
  }

  return lines.join("\n");
}
