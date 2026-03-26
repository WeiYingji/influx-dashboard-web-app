// FIXME: get credentials from user input/token
import { InfluxDB, Point } from '@influxdata/influxdb-client';
import {
  FieldsResponse,
  FieldInfo,
  FluxRow,
  FluxDataType,
  Operator,
  FluxBucketSchemaRow,
  FluxMeasurementSchemaRow,
  TagKeysResponse,
  TagValuesResponse,
  FluxTagSchemaRow,
} from '../types/flux';

const url = process.env.INFLUXDB_URL || 'http://localhost:8086';
const token = process.env.INFLUXDB_TOKEN || '';
const org = process.env.INFLUXDB_ORG || '';
const bucket = process.env.INFLUXDB_BUCKET || '';

const client = new InfluxDB({ url, token });

export const writeApi = client.getWriteApi(org, bucket, 'ns');
export const queryApi = client.getQueryApi(org);

export async function writeData(point: Point) {
  writeApi.writePoint(point);
  await writeApi.flush();
}

export async function queryData(fluxQuery: string) {
  const rows = await queryApi.collectRows(fluxQuery);
  return rows;
}

export const getBuckets = async (): Promise<string[]> => {
  const query = [
    'import "influxdata/influxdb"',
    'import "strings"',
    'influxdb.buckets()',
    // Exclude system buckets starting with '_'
    `  |> filter(fn: (r) => not strings.hasPrefix(v: r.name, prefix: "_"))`,
  ].join('\n');

  const rows = await queryData(query);
  const results: string[] = [];
  (rows as FluxBucketSchemaRow[]).forEach((row) => {
    results.push(row.name);
  });
  return results;
};

export const getMeasurements = async (query: string): Promise<string[]> => {
  const rows = await queryData(query);
  const results: string[] = [];

  for (const row of rows as FluxMeasurementSchemaRow[]) {
    results.push(row._value);
  }

  return results;
};

export const getFieldsAndTypes = async (query: string): Promise<FieldsResponse> => {
  const rows = await queryData(query);

  const fields: FieldInfo[] = [];

  (rows as FluxRow[]).forEach((row) => {
    if (row._field && row._value !== undefined) {
      let type: FluxDataType;
      let operators: Operator[];

      if (typeof row._value === 'number') {
        type = Number.isInteger(row._value) ? 'int' : 'float';
        operators = ['<', '<=', '>', '>=', '==', '!='];
      } else if (typeof row._value === 'boolean') {
        type = 'bool';
        operators = ['==', '!='];
      } else if (typeof row._value === 'string') {
        type = 'string';
        operators = ['==', '!=', '=~', '!~'];
      } else {
        type = 'unknown';
        operators = ['==', '!='];
      }

      fields.push({ field: row._field, type, operators });
    }
  });

  return { fields };
};

export const getTags = async (query: string): Promise<TagKeysResponse> => {
  const rows = await queryData(query);
  const tags: string[] = [];
  (rows as FluxTagSchemaRow[]).forEach((row) => {
    tags.push(row._value);
  });
  return { tags };
};

export const getTagValues = async (query: string): Promise<string[]> => {
  const rows = await queryData(query);
  const results: string[] = [];
  (rows as FluxTagSchemaRow[]).forEach((row) => {
    results.push(row._value);
  });
  return results;
};
