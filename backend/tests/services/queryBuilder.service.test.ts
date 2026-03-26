import { describe, expect, it } from '@jest/globals';
import { buildFluxQuery } from '../../src/services/queryBuilder.service';
import { BuildQueryRequest } from '../../src/types/queryBuilder';

const baseReq = (overrides: Partial<BuildQueryRequest> = {}): BuildQueryRequest => ({
  bucket: 'b1',
  measurements: ['airSensors', 'weather'],
  timeRange: { start: '-1h' },
  ...overrides,
});

describe('buildFluxQuery (service)', () => {
  it('single bucket', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ bucket: 'only' }));
    expect(fluxQuery).toContain('from(bucket: "only")');
  });

  it('includes end time when provided', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({ timeRange: { start: '-24h', end: '2025-09-01T00:00:00Z' } }),
    );
    expect(fluxQuery).toContain('range(start: -24h, stop: 2025-09-01T00:00:00Z)');
  });

  it('absolute start without end -> emits only start', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ timeRange: { start: '2025-09-01T00:00:00Z' } }));
    expect(fluxQuery).toContain('range(start: 2025-09-01T00:00:00Z)');
    expect(fluxQuery).not.toContain('stop:');
  });

  it('relative end is allowed (passes through)', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ timeRange: { start: '-24h', end: '-10m' } }));
    expect(fluxQuery).toContain('range(start: -24h, stop: -10m)');
  });

  it('fieldNames include/exclude become _field filters', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({ fieldNames: { include: ['temperature', 'humidity'], exclude: ['debug'] } }),
    );
    expect(fluxQuery).toMatch(/_field == "temperature" or r\._field == "humidity"/);
    expect(fluxQuery).toMatch(/filter\(fn: \(r\) => not \(\s*r\._field == "debug"\s*\)\)/);
  });

  it('exclude only (no include) -> emits NOT _field filter', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ fieldNames: { exclude: ['debug', 'raw'] } }));
    expect(fluxQuery).toMatch(/not \(\s*r\._field == "debug"\s*or\s*r\._field == "raw"\s*\)/);
  });

  it('include only (no exclude) -> emits OR on _field', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({ fieldNames: { include: ['temperature', 'humidity'] } }),
    );
    expect(fluxQuery).toMatch(/_field == "temperature" or r\._field == "humidity"/);
  });

  it('boolean value filters (OR of two conds, numeric)', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        filters: {
          type: 'group',
          op: 'OR',
          items: [
            { type: 'cond', field: 'temperature', op: '>', value: 25 },
            { type: 'cond', field: 'humidity', op: '<=', value: 80 },
          ],
        },
      }),
    );
    expect(fluxQuery).toMatch(
      /\(r\._field == "temperature" and r\._value > 25\)\s+or\s+\(r\._field == "humidity" and r\._value <= 80\)/,
    );
  });

  it('nested boolean filters (OR of (AND ..))', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        filters: {
          type: 'group',
          op: 'OR',
          items: [
            {
              type: 'group',
              op: 'AND',
              items: [
                { type: 'cond', field: 'temperature', op: '>', value: 20 },
                { type: 'cond', field: 'temperature', op: '<', value: 30 },
              ],
            },
            { type: 'cond', field: 'humidity', op: '<=', value: 80 },
          ],
        },
      }),
    );
    expect(fluxQuery).toMatch(/_field == "temperature" and r\._value > 20/);
    expect(fluxQuery).toMatch(/_field == "temperature" and r\._value < 30/);
    expect(fluxQuery).toMatch(/\)\s+or\s+\(r\._field == "humidity" and r\._value <= 80\)/);
  });

  it('supports many measurements (OR chain)', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ measurements: ['m1', 'm2', 'm3', 'm4'] }));
    expect(fluxQuery).toMatch(
      /_measurement == "m1".+or.+_measurement == "m2".+or.+_measurement == "m3".+or.+_measurement == "m4"/s,
    );
  });

  it('no measurements provided -> no _measurement filter', () => {
    const { fluxQuery } = buildFluxQuery(baseReq({ measurements: undefined }));
    expect(fluxQuery).not.toMatch(/_measurement ==/);
  });

  it('escapes quotes in bucket/measurement/field names', () => {
    const { fluxQuery } = buildFluxQuery({
      bucket: 'b"q',
      measurements: ['m"q'],
      timeRange: { start: '-1h' },
      fieldNames: { include: ['f"q'] },
    });
    expect(fluxQuery).toContain('from(bucket: "b\\"q")');
    expect(fluxQuery).toMatch(/_measurement == "m\\"q"/);
    expect(fluxQuery).toMatch(/_field == "f\\"q"/);
  });

  it('order of pipeline steps is correct', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        fieldNames: { include: ['temperature'] },
        filters: {
          type: 'group',
          op: 'OR',
          items: [{ type: 'cond', field: 'temperature', op: '>=', value: 10 }],
        },
      }),
    );
    const rangeIdx = fluxQuery.indexOf('|> range(');
    const measIdx = fluxQuery.indexOf('|> filter(fn: (r) => r._measurement');
    const fieldIdx = fluxQuery.indexOf('|> filter(fn: (r) => (r._field == "temperature"))');
    const valIdx = fluxQuery.indexOf('r._field == "temperature" and r._value >=');

    expect(rangeIdx).toBeGreaterThan(-1);
    expect(measIdx).toBeGreaterThan(rangeIdx);
    expect(fieldIdx).toBeGreaterThan(measIdx);
    expect(valIdx).toBeGreaterThan(fieldIdx);
  });

  it('supports all tag filter operators', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        tagFilters: {
          type: 'tag-group',
          op: 'AND',
          items: [
            { type: 'tag-cond', tagKey: 'host', op: '!=', tagValue: 'server2' },
            { type: 'tag-cond', tagKey: 'region', op: '=~', tagValue: '/^us-.*/' },
            { type: 'tag-cond', tagKey: 'env', op: '!~', tagValue: '/prod|staging/' },
            { type: 'tag-cond', tagKey: 'version', op: '>', tagValue: '1.0' },
            { type: 'tag-cond', tagKey: 'active', op: '==', tagValue: 'true' },
          ],
        },
      }),
    );
    expect(fluxQuery).toMatch(/r\["host"\] != "server2"/);
    expect(fluxQuery).toMatch(/r\["region"\] =~ \/(\^)?us-.*\//);
    expect(fluxQuery).toMatch(/r\["env"\] !~ \/prod\|staging\//);
    expect(fluxQuery).toMatch(/r\["version"\] > "1.0"/);
    expect(fluxQuery).toMatch(/r\["active"\] == "true"/);
  });

  it('supports tagFilters as AND/OR boolean tree', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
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
                { type: 'tag-cond', tagKey: 'env', op: '==', tagValue: 'prod' },
              ],
            },
          ],
        },
      }),
    );
    // Should contain: (r["host"] == "server1" or (r["region"] == "us-west" and r["env"] == "prod"))
    expect(fluxQuery).toMatch(
      /\(r\["host"\] == "server1"\s+or\s+\(r\["region"\] == "us-west"\s+and\s+r\["env"\] == "prod"\)\)/,
    );
  });

  it('union operation emits separate pipelines and union call', () => {
    const req: BuildQueryRequest = {
      ...baseReq({ fieldNames: undefined }),
      operation: 'union',
      subQueries: [
        {
          bucket: 'b2',
          measurements: ['m2'],
          timeRange: { start: '-6h', end: '-1h' },
          fieldNames: { include: ['pressure'] },
        },
      ],
    };

    const { fluxQuery } = buildFluxQuery(req);

    expect(fluxQuery).toMatch(/q0 =\s*\nfrom\(bucket: "b1"\)/);
    expect(fluxQuery).toMatch(/q1 =\s*\nfrom\(bucket: "b2"\)/);
    expect(fluxQuery).toMatch(/union\(tables: \[q0, q1\]\)/);
    expect(fluxQuery).toMatch(/_measurement == "airSensors"/);
    expect(fluxQuery).toMatch(/_measurement == "m2"/);
    expect(fluxQuery).toMatch(/_field == "pressure"/);
  });

  it('adds rename stage when columns map is provided', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({ rename: { columns: { _value: 'tempValue', _measurement: 'series' } } }),
    );
    expect(fluxQuery).toMatch(
      /\|> rename\(columns: \{"_value": "tempValue", "_measurement": "series"\}\)/,
    );
  });

  it('appends pivot when provided', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        pivot: {
          rowKey: ['_time'],
          columnKey: ['_field'],
          valueColumn: '_value',
        },
      }),
    );
    expect(fluxQuery).toContain(
      '|> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")',
    );
  });

  it('pivot comes before rename in pipeline', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        pivot: {
          rowKey: ['_time'],
          columnKey: ['_field'],
          valueColumn: '_value',
        },
        rename: { columns: { temperature: 'temp', humidity: 'hum' } },
      }),
    );
    const pivotIdx = fluxQuery.indexOf('|> pivot(');
    const renameIdx = fluxQuery.indexOf('|> rename(');
    expect(pivotIdx).toBeGreaterThan(-1);
    expect(renameIdx).toBeGreaterThan(-1);
    expect(pivotIdx).toBeLessThan(renameIdx);
  });

  it('appends calculation when provided', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        calculation: { fn: 'mean' },
      }),
    );
    expect(fluxQuery).toContain('|> mean()');
  });

  it('difference without pivot emits default columns', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        calculation: { fn: 'difference' },
      }),
    );
    expect(fluxQuery).toContain('|> difference()');
  });

  it('difference uses pivot columns when pivoted', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        fieldNames: { include: ['temperature', 'humidity'] },
        pivot: {
          rowKey: ['_time'],
          columnKey: ['_field'],
          valueColumn: '_value',
        },
        calculation: { fn: 'difference' },
      }),
    );
    expect(fluxQuery).toContain('|> difference(columns: ["temperature", "humidity"])');
  });

  it('difference keeps explicit options intact', () => {
    const { fluxQuery } = buildFluxQuery(
      baseReq({
        calculation: {
          fn: 'difference',
          columns: ['load'],
          keepFirst: true,
          nonNegative: false,
          initialZero: true,
        },
      }),
    );
    expect(fluxQuery).toContain(
      '|> difference(columns: ["load"], keepFirst: true, nonNegative: false, initialZero: true)',
    );
  });
});
