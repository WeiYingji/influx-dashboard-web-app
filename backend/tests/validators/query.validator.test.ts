import { describe, it, expect } from '@jest/globals';
import {
  validateBuildQueryRequest,
  validateBuildSubQueryRequest,
} from '../../src/validators/query.validator';
import { BuildQueryRequest, PivotParams } from '../../src/types/queryBuilder';

const subBase = (overrides: Partial<BuildQueryRequest> = {}): BuildQueryRequest => ({
  bucket: 'b1',
  timeRange: { start: '-1h' },
  ...overrides,
});

const base = (overrides: Partial<BuildQueryRequest> = {}): BuildQueryRequest =>
  subBase({ measurements: ['airSensors'], ...overrides });

describe('validateBuildSubQueryRequest', () => {
  it('ok: minimal sub-query payload', () => {
    const req = subBase();
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: missing bucket', () => {
    const req = subBase({ bucket: '' });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/bucket/i);
  });

  it('error: timeRange.start is required', () => {
    const req = subBase({ timeRange: { start: '  ' } as any });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/timeRange\.start/i);
      expect(result.path).toBe('timeRange.start');
    }
  });

  it('error: timeRange.end must be string when provided', () => {
    const req = subBase({ timeRange: { start: '-1h', end: 42 as any } });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/timeRange\.end/i);
      expect(result.path).toBe('timeRange.end');
    }
  });

  it('ok: measurements accept empty array', () => {
    const req = subBase({ measurements: [] });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: fieldNames include/exclude must be arrays of strings', () => {
    const req = subBase({
      fieldNames: { include: ['temperature', 123 as any], exclude: ['debug'] },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/fieldNames\.include/i);
      expect(result.path).toBe('fieldNames.include');
    }
  });

  it('error: numeric operator requires number', () => {
    const req = subBase({
      filters: {
        type: 'group',
        op: 'AND',
        items: [{ type: 'cond', field: 'temperature', op: '>', value: 'hot' as any }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/number.*operator/i);
      expect(result.path).toMatch(/filters\.items\[0\]\.value/);
    }
  });

  it('error: invalid regex literal (missing slashes)', () => {
    const req = subBase({
      filters: {
        type: 'group',
        op: 'OR',
        items: [{ type: 'cond', field: 'sensor', op: '=~', value: '^prod-\\d+' }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/regex literal/i);
  });

  it('ok: valid regex literal', () => {
    const req = subBase({
      filters: {
        type: 'group',
        op: 'OR',
        items: [{ type: 'cond', field: 'sensor', op: '=~', value: '/^prod-\\d+/' }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: group must have non-empty items', () => {
    const req = subBase({ filters: { type: 'group', op: 'AND', items: [] } });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/non-empty/i);
  });

  it('ok: valid tagFilters (AND/OR tree)', () => {
    const req = subBase({
      tagFilters: {
        type: 'tag-group',
        op: 'OR',
        items: [
          { type: 'tag-cond', tagKey: 'host', op: '==', tagValue: 'server1' },
          {
            type: 'tag-group',
            op: 'AND',
            items: [
              { type: 'tag-cond', tagKey: 'region', op: '==', tagValue: 'us-west' },
              { type: 'tag-cond', tagKey: 'env', op: '!=', tagValue: 'prod' },
            ],
          },
        ],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: tagValue must be string', () => {
    const req = subBase({
      tagFilters: {
        type: 'tag-group',
        op: 'AND',
        items: [{ type: 'tag-cond', tagKey: 'host', op: '==', tagValue: 123 as any }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/tagValue must be a string/i);
      expect(result.path).toMatch(/tagFilters\.items\[0\]\.tagValue/);
    }
  });

  it('error: tagValue must be regex literal for regex op', () => {
    const req = subBase({
      tagFilters: {
        type: 'tag-group',
        op: 'AND',
        items: [{ type: 'tag-cond', tagKey: 'region', op: '=~', tagValue: 'us-west' }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/regex literal/i);
      expect(result.path).toMatch(/tagFilters\.items\[0\]\.tagValue/);
    }
  });

  it('ok: tagValue is valid regex literal for regex op', () => {
    const req = subBase({
      tagFilters: {
        type: 'tag-group',
        op: 'AND',
        items: [{ type: 'tag-cond', tagKey: 'region', op: '=~', tagValue: '/us-.*/' }],
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('ok: rename with columns map', () => {
    const req = subBase({
      rename: {
        columns: { _value: 'temperature', _time: 'time' },
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: rename columns values must be non-empty strings', () => {
    const req = subBase({
      rename: {
        columns: { _value: '' },
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/rename\.columns/i);
      expect(result.path).toContain('rename.columns');
    }
  });

  it('ok: pivot with empty object', () => {
    const req = subBase({
      pivot: {} as PivotParams,
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('ok: pivot with rowKey, columnKey, valueColumn', () => {
    const req = subBase({
      pivot: {
        rowKey: ['_time'],
        columnKey: ['_field'],
        valueColumn: '_value',
      },
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: pivot requires non-empty arrays', () => {
    const req = subBase({
      pivot: { rowKey: [], columnKey: ['_field'], valueColumn: '_value' } as any,
    });
    const result = validateBuildSubQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/pivot\.rowKey/i);
      expect(result.path).toBe('pivot.rowKey');
    }
  });
});

describe('validateBuildQueryRequest', () => {
  it('ok: minimal valid payload', () => {
    const req = base();
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: missing bucket', () => {
    const req = base({ bucket: '' });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/bucket/i);
  });

  it('error: buckets as array', () => {
    const req = base({ bucket: ['b1'] as any });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/bucket/i);
  });

  it('ok: fieldNames include/exclude arrays', () => {
    const req = base({ fieldNames: { include: ['temperature'], exclude: ['debug'] } });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(true);
  });

  it('error: requires union operation when subQueries are provided', () => {
    const req = base({ subQueries: [subBase()] });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/operation must be "union"/i);
      expect(result.path).toBe('operation');
    }
  });

  it('error: propagates nested subQuery validation failure with path context', () => {
    const req = base({
      operation: 'union',
      subQueries: [subBase({ bucket: '' })],
    });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.path).toBe('subQueries[0]bucket');
    }
  });

  it('ok: union operation with valid subQueries', () => {
    const req = base({
      operation: 'union',
      subQueries: [subBase({ bucket: 'b2' })],
    });
    const result = validateBuildQueryRequest(req);
    expect(result.ok).toBe(true);
  });
});
