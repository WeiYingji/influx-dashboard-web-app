import { Request, Response, Router } from 'express';
import {
  buildFieldQuery,
  buildFluxQuery,
  buildMeasurementsQuery,
  buildTagKeysQuery,
  buildTagValuesQuery,
  getRenameableColumns,
} from '../services/queryBuilder.service';

import { GrafanaService } from '../services/grafana.service';
import {
  getBuckets,
  getFieldsAndTypes,
  getMeasurements,
  getTags,
  getTagValues,
} from '../services/influx.service';
import { BuildQueryRequest, RenameColumnsQueryParams } from '../types/queryBuilder';
import { validateBuildQueryRequest } from '../validators/query.validator';

const router = Router();
let grafanaService: GrafanaService;
/**
 * @openapi
 * /query/build:
 *   post:
 *     summary: Build a Flux query string
 *     tags: [Query]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - bucket
 *               - timeRange
 *             properties:
 *               bucket:
 *                 type: string
 *                 description: Only one bucket name is supported.
 *                 example: "mybucket"
 *               timeRange:
 *                 type: object
 *                 description: Start and optional end. If end is omitted/null, now() is used.
 *                 required: [start]
 *                 properties:
 *                   start:
 *                     type: string
 *                     description: Relative (e.g. -1h, -30m) or absolute (RFC3339) time.
 *                     example: "-1h"
 *                   end:
 *                     type: string
 *                     nullable: true
 *                     description: Relative (e.g. "-10m") or absolute (RFC3339). If null/omitted, now() is used.
 *                     example: "2025-09-01T00:00:00Z"
 *               measurements:
 *                 type: array
 *                 description: Optional one or more measurement names (Flux filters on _measurement).
 *                 items:
 *                   type: string
 *                 example: ["airSensors", "weather"]
 *               fieldNames:
 *                 type: object
 *                 description: Optional field name selection mapped to Flux filters on _field.
 *                 properties:
 *                   include:
 *                     type: array
 *                     items:
 *                       type: string
 *                     example: ["temperature", "humidity"]
 *                   exclude:
 *                     type: array
 *                     items:
 *                       type: string
 *                     example: ["debug"]
 *               filters:
 *                 type: object
 *                 description: |
 *                   Boolean tree of value predicates. Each condition targets ONE field and compiles to:
 *                   (r._field == "<name>" and r._value <op> <value>).
 *                   NOTE: In Flux, rows are per-field; therefore "AND" across DIFFERENT fields
 *                   does not match a single row unless you pivot/join first. Use OR across fields,
 *                   or filter a single field with AND/OR on its value tests.
 *                 required: [type, op, items]
 *                 properties:
 *                   type: { type: string, enum: [group] }
 *                   op:
 *                     type: string
 *                     enum: [AND, OR]
 *                   items:
 *                     type: array
 *                     items:
 *                       oneOf:
 *                         - type: object
 *                           required: [type, field, op, value]
 *                           properties:
 *                             type: { type: string, enum: [cond] }
 *                             field: { type: string, example: "temperature" }
 *                             op:
 *                               type: string
 *                               enum: ["==","!=",">",">=","<","<=","=~","!~"]
 *                             value:
 *                               oneOf:
 *                                - type: number
 *                                  example: 25.5
 *                                - type: string
 *                                  example: active
 *                                - type: boolean
 *                                  example: true
 *                         - type: object
 *                           required: [type, op, items]
 *                           properties:
 *                             type: { type: string, enum: [group] }
 *                             op: { type: string, enum: [AND, OR] }
 *                             items:
 *                               type: array
 *                               items:
 *                                oneOf:
 *                                  - type: object
 *                                    required: [type, field, op, value]
 *                                    properties:
 *                                      type: { type: string, enum: [cond] }
 *                                      field: { type: string, example: temperature }
 *                                      op: { type: string, enum: ["==","!=",">",">=","<","<=","=~","!~"] }
 *                                      value: {}
 *                                  - type: object
 *                                    required: [type, op, items]
 *                                    properties:
 *                                      type: { type: string, enum: [group] }
 *                                      op: { type: string, enum: [AND, OR] }
 *                                      items:
 *                                        type: array
 *                                        items: {}
 *                 example:
 *                   type: group
 *                   op: OR
 *                   items:
 *                     - type: group
 *                       op: AND
 *                       items:
 *                         - type: cond
 *                           field: temperature
 *                           op: ">"
 *                           value: 25
 *                         - type: cond
 *                           field: humidity
 *                           op: "<="
 *                           value: 80
 *                     - type: cond
 *                       field: status
 *                       op: "=="
 *                       value: active
 *               tagFilters:
 *                 description: Boolean tree of tag predicates.
 *                 type: object
 *                 required: [type, op, items]
 *                 properties:
 *                   type:
 *                     type: string
 *                     enum: [tag-group]
 *                   op:
 *                     type: string
 *                     enum: [AND, OR]
 *                   items:
 *                     type: array
 *                     items:
 *                       oneOf:
 *                         - type: object
 *                           required: [type, tagKey, op, tagValue]
 *                           properties:
 *                             type:
 *                               type: string
 *                               enum: [tag-cond]
 *                             tagKey:
 *                               type: string
 *                               example: "country"
 *                             op:
 *                               type: string
 *                               enum: ["==","!=",">",">=","<","<=","=~","!~"]
 *                             tagValue:
 *                               type: string
 *                               example: "Australia"
 *                         - type: object
 *                           required: [type, op, items]
 *                           properties:
 *                             type:
 *                               type: string
 *                               enum: [tag-group]
 *                             op:
 *                               type: string
 *                               enum: [AND, OR]
 *                             items:
 *                               type: array
 *                               items: {}
 *                 example:
 *                   type: tag-group
 *                   op: OR
 *                   items:
 *                     - { "type": "tag-cond", "tagKey": "host", "op": "==", "tagValue": "service1" }
 *                     - {
 *                         "type": "tag-group",
 *                         "op": "AND",
 *                         "items": [
 *                           { "type": "tag-cond", "tagKey": "region", "op": "==", "tagValue": "us-west" },
 *                           { "type": "tag-cond", "tagKey": "env", "op": "!=", "tagValue": "prod" }
 *                         ]
 *                       }
 *               rename:
 *                 type: object
 *                 description: Optional rename stage appended after filtering.
 *                 properties:
 *                   columns:
 *                     type: object
 *                     additionalProperties:
 *                       type: string
 *                     description: Mapping of existing column names to new names.
 *                     example:
 *                       "_value": "temperature"
 *                       "_measurement": "series"
 *               pivot:
 *                 type: object
 *                 description: Optional pivot stage to reshape series after filtering.
 *                 required: [rowKey, columnKey, valueColumn]
 *                 properties:
 *                   rowKey:
 *                     type: array
 *                     items:
 *                       type: string
 *                     description: Columns whose unique values remain as rows.
 *                     example: ["_time"]
 *                   columnKey:
 *                     type: array
 *                     items:
 *                       type: string
 *                     description: Columns whose values form new column headers.
 *                     example: ["_field", "sensor_id"]
 *                   valueColumn:
 *                     type: string
 *                     description: Column whose values populate the pivoted cells.
 *                     example: "_value"
 *               subQueries:
 *                 type: array
 *                 description: Optional additional queries to combine with this one. Each sub-query must have its own bucket,  timeRange, measurements, fieldNames, filters, and tagFilters.
 *                 example:
 *                 - {"bucket": "mybucket2",
 *                    "timeRange": { "start": "-1y", "end": "-1h" }}
 *               operation:
 *                 type: string
 *                 enum: [union]
 *                 description: How to combine the main query with sub-queries. Only 'union' is supported now.
 *                 example: "union"
 *
 *     responses:
 *       200:
 *         description: Flux built successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 fluxQuery:
 *                   type: string
 *                   example: >
 *                     from(bucket: "mybucket")
 *                     |> range(start: -1h)
 *                     |> filter(fn: (r) => r._measurement == "airSensors" or r._measurement == "weather")
 *                     |> filter(fn: (r) => (r._field == "temperature" or r._field == "humidity"))
 *                     |> filter(fn: (r) => (r._field == "temperature" and r._value > 25) or (r._field == "humidity" and r._value <= 80))
 *                     |> filter(fn: (r) => (r["host"] == "server1" or (r["region"] == "us-west" and r["env"] != "prod"))
 *       400:
 *         description: Bad request - invalid parameters
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Invalid bucket"
 *                   description: "Error message describing what parameter is invalid"
 */
router.post('/build', (req: Request, res: Response) => {
  const validation = validateBuildQueryRequest(req.body);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error, path: validation.path });
  }

  const { fluxQuery } = buildFluxQuery(req.body as BuildQueryRequest);
  return res.json({ fluxQuery });
});

/**
 * @openapi
 * /query/execute:
 *   post:
 *     summary: Execute a Flux query
 *     tags: [Query]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fluxQuery:
 *                 type: string
 *                 example: 'from(bucket:"mybucket") |> range(start:-1h)'
 *               panelType:
 *                 type: string
 *                 enum: [timeseries, graph, heatmap, histogram, stat, gauge, bargauge, barchart, table]
 *                 default: timeseries
 *                 description: The type of Grafana panel to create
 *                 example: "timeseries"
 *     responses:
 *       200:
 *         description: Query executed successfully with embed URL
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 embedUrl:
 *                   type: string
 *                   example: "https://grafana.com/embed/d/abc123/1?orgId=1&kiosk=tv"
 *                 dashboardUid:
 *                   type: string
 *                   example: "abc123"
 *                 panelId:
 *                   type: number
 *                   example: 1
 *                 panelType:
 *                   type: string
 *                   example: "timeseries"
 *                 query:
 *                   type: string
 *                   example: "from(bucket:\"mybucket\") |> range(start:-1h)"
 *                 message:
 *                   type: string
 *                   example: "Grafana panel created successfully"
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: "2025-01-27T10:30:00.000Z"
 *       400:
 *         description: Bad request - invalid parameters
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Query execution failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/execute', async (req, res) => {
  console.log('=== Query Execute Request ===');
  console.log('Request body:', {
    fluxQuery: req.body.fluxQuery ? req.body.fluxQuery.substring(0, 100) + '...' : 'Missing',
    panelType: req.body.panelType || 'default',
  });

  if (!grafanaService) {
    grafanaService = new GrafanaService();
  }

  const { fluxQuery, panelType = 'timeseries' } = req.body;

  try {
    // 입력 유효성 검사
    if (!fluxQuery || !fluxQuery.trim()) {
      console.log('Validation failed: Flux query is required');
      return res.status(400).json({
        code: 400,
        message: 'Flux query is required',
        success: false,
      });
    }

    const validPanelTypes = [
      'timeseries',
      'graph',
      'heatmap',
      'histogram',
      'stat',
      'gauge',
      'bargauge',
      'barchart',
      'table',
    ];

    if (!validPanelTypes.includes(panelType)) {
      console.log('Validation failed: Invalid panel type:', panelType);
      return res.status(400).json({
        code: 400,
        message: `Invalid panel type. Valid types: ${validPanelTypes.join(', ')}`,
        success: false,
      });
    }

    console.log(`Creating ${panelType} panel for query:`, fluxQuery.substring(0, 100) + '...');

    // Grafana 패널 생성
    const result = await grafanaService.processQuery(fluxQuery, panelType);

    console.log('Query execution successful:', {
      success: result.success,
      panelType: result.panelType,
      dashboardUid: result.dashboardUid,
      panelId: result.panelId,
    });

    res.json(result);
  } catch (err: any) {
    console.error('=== Query Execute Error ===');
    console.error('Error details:', {
      message: err.message,
      stack: err.stack,
      panelType,
      queryLength: fluxQuery ? fluxQuery.length : 0,
    });

    res.status(500).json({
      code: 500,
      message: err.message || 'Failed to create Grafana panel',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/measurements:
 *   get:
 *     summary: retrieve measurements for a given bucket
 *     tags: [Query]
 *     parameters:
 *       - in: query
 *         name: bucket
 *         required: true
 *         schema:
 *           type: string
 *           example: mybucket
 *         description: Name of the InfluxDB bucket
 *     responses:
 *       '200':
 *         description: measurements in this bucket
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tags:
 *                   type: array
 *                   items:
 *                     type: string
 *             example:
 *               tags: ["measurement1", "measurement2", "measurement3"]
 *       '400':
 *         description: Missing required params
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/measurements', async (req: Request, res: Response) => {
  const { bucket } = req.query;

  if (!bucket) {
    return res.status(400).json({
      error: 'Missing required params: bucket or time range start',
    });
  }
  try {
    const { fluxQuery } = buildMeasurementsQuery(bucket as string);
    const measurements = await getMeasurements(fluxQuery);
    res.json(measurements);
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to retrieve measurements',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/fields:
 *   get:
 *     summary: retrieve fields and their types for a given bucket and optional measurements and time range
 *     tags: [Query]
 *     parameters:
 *       - in: query
 *         name: bucket
 *         required: true
 *         schema:
 *           type: string
 *           example: mybucket
 *         description: Name of the InfluxDB bucket
 *       - in: query
 *         name: measurements
 *         required: false
 *         schema:
 *           type: string
 *           example: airSensors,weather
 *         description: Comma-separated list of measurement names
 *       - in: query
 *         name: time_start
 *         required: true
 *         schema:
 *           type: string
 *           example: 2025-09-01T00:00:00Z
 *         description: Start of the time range (RFC3339 timestamp or relative duration, e.g. `-30d`)
 *       - in: query
 *         name: time_end
 *         required: false
 *         schema:
 *           type: string
 *           example: 2025-09-02T00:00:00Z
 *         description: End of the time range (RFC3339 timestamp, relative duration, or `-30d`)
 *     responses:
 *       '200':
 *         description: Fields with their types and valid comparison operators
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 fields:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                         example: "air_temp_degc"
 *                       type:
 *                         type: string
 *                         enum: [float, int, string, bool]
 *                         example: "float"
 *                       operators:
 *                         type: array
 *                         items:
 *                           type: string
 *                         example: ["<", "<=", ">", ">=", "==", "!="]
 *             example:
 *               fields:
 *                 - field: "air_temp_degc"
 *                   type: "float"
 *                   operators: ["<", "<=", ">", ">=", "==", "!="]
 *                 - field: "humidity"
 *                   type: "int"
 *                   operators: ["<", "<=", ">", ">=", "==", "!="]
 *                 - field: "station_waterquality"
 *                   type: "string"
 *                   operators: ["==", "!=", "=~", "!~"]
 *                 - field: "active"
 *                   type: "bool"
 *                   operators: ["==", "!="]
 *       '400':
 *         description: Missing required params
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/fields', async (req: Request, res: Response) => {
  const { bucket, measurements, time_start, time_end } = req.query;

  if (!bucket || !time_start) {
    return res.status(400).json({
      error: 'Missing required params: bucket or time range start',
    });
  }
  try {
    const { fluxQuery } = buildFieldQuery({
      bucket: bucket as string,
      measurements: measurements ? (measurements as string).split(',') : undefined,
      timeRange: { start: time_start as string, end: time_end as string | undefined },
    });
    const fields = await getFieldsAndTypes(fluxQuery);
    res.json(fields);
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to create retrieve fields',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/buckets:
 *   get:
 *     summary: retrieve buckets for the given organization ID (for now, only one org is supported)
 *     tags: [Query]
 *     responses:
 *       '200':
 *         description: buckets
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tags:
 *                   type: array
 *                   items:
 *                     type: string
 *             example:
 *               tags: ["bucket1", "bucket2", "bucket3"]
 *       '400':
 *         description: Client error
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/buckets', async (req: Request, res: Response) => {
  try {
    const tags = await getBuckets();
    res.json(tags);
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to retrieve buckets',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/tag-keys:
 *   get:
 *     summary: retrieve tags
 *     tags: [Query]
 *     parameters:
 *       - in: query
 *         name: bucket
 *         required: true
 *         schema:
 *           type: string
 *           example: mybucket
 *         description: Name of the InfluxDB bucket
 *       - in: query
 *         name: measurements
 *         required: false
 *         schema:
 *           type: string
 *           example: airSensors,weather
 *         description: Comma-separated list of measurement names
 *       - in: query
 *         name: time_start
 *         required: true
 *         schema:
 *           type: string
 *           example: 2025-09-01T00:00:00Z
 *         description: Start of the time range (RFC3339 timestamp or relative duration, e.g. `-30d`)
 *       - in: query
 *         name: time_end
 *         required: false
 *         schema:
 *           type: string
 *           example: 2025-09-02T00:00:00Z
 *         description: End of the time range (RFC3339 timestamp, relative duration, or `-30d`)
 *       - in: query
 *         name: include_internal
 *         required: false
 *         schema:
 *           type: boolean
 *           example: false
 *         description: internal tags such as _field, _value, _start, can be used for pivot column options
 *     responses:
 *       '200':
 *         description: tags in this bucket filtered by measurements and time range
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tags:
 *                   type: array
 *                   items:
 *                     type: string
 *             example:
 *               tags: ["tag1", "tag2", "tag3"]
 *       '400':
 *         description: Missing required params
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/tag-keys', async (req: Request, res: Response) => {
  const { bucket, measurements, time_start, time_end, include_internal } = req.query;

  if (!bucket || !time_start) {
    return res.status(400).json({
      error: 'Missing required params: bucket or time range start',
    });
  }
  try {
    const { fluxQuery } = buildTagKeysQuery({
      bucket: bucket as string,
      measurements: measurements ? (measurements as string).split(',') : undefined,
      timeRange: { start: time_start as string, end: time_end as string | undefined },
      include_internal: include_internal == 'true',
    });
    const tags = await getTags(fluxQuery);
    res.json(tags);
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to retrieve tags',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/tag-values:
 *   get:
 *     summary: retrieve tag values by tag key
 *     tags: [Query]
 *     parameters:
 *       - in: query
 *         name: bucket
 *         required: true
 *         schema:
 *           type: string
 *           example: mybucket
 *         description: Name of the InfluxDB bucket
 *       - in: query
 *         name: tag_key
 *         required: true
 *         schema:
 *           type: string
 *           example: country
 *         description: key of the tag to retrieve values for
 *       - in: query
 *         name: measurements
 *         required: false
 *         schema:
 *           type: string
 *           example: airSensors,weather
 *         description: Comma-separated list of measurement names
 *       - in: query
 *         name: time_start
 *         required: true
 *         schema:
 *           type: string
 *           example: 2025-09-01T00:00:00Z
 *         description: Start of the time range (RFC3339 timestamp or relative duration, e.g. `-30d`)
 *       - in: query
 *         name: time_end
 *         required: false
 *         schema:
 *           type: string
 *           example: 2025-09-02T00:00:00Z
 *         description: End of the time range (RFC3339 timestamp, relative duration, or `-30d`)
 *     responses:
 *       '200':
 *         description: tag values by the given tag key in this bucket filtered by measurements and time range
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 key:
 *                   type: string
 *                 values:
 *                   type: array
 *                   items:
 *                     type: string
 *             example:
 *               key: "country"
 *               values: ["aus", "usa", "aut"]
 *       '400':
 *         description: Missing required params
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/tag-values', async (req: Request, res: Response) => {
  const { bucket, measurements, time_start, time_end, tag_key } = req.query;

  if (!bucket || !time_start || !tag_key) {
    return res.status(400).json({
      error: 'Missing required params: bucket, tag key, or time range start',
    });
  }
  try {
    const { fluxQuery } = buildTagValuesQuery({
      bucket: bucket as string,
      measurements: measurements ? (measurements as string).split(',') : undefined,
      timeRange: { start: time_start as string, end: time_end as string | undefined },
      tagKey: tag_key as string,
    });
    const values = await getTagValues(fluxQuery);
    res.json({ key: tag_key, values });
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to retrieve tag values',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

/**
 * @openapi
 * /query/rename-columns:
 *   get:
 *     summary: retrieve available column names for renaming based on pivot configuration
 *     tags: [Query]
 *     parameters:
 *       - in: query
 *         name: bucket
 *         required: true
 *         schema:
 *           type: string
 *           example: mybucket
 *         description: Name of the InfluxDB bucket
 *       - in: query
 *         name: measurements
 *         required: false
 *         schema:
 *           type: string
 *           example: airSensors,weather
 *         description: Comma-separated list of measurement names
 *       - in: query
 *         name: time_start
 *         required: true
 *         schema:
 *           type: string
 *           example: -1h
 *         description: Start of the time range (RFC3339 timestamp or relative duration)
 *       - in: query
 *         name: time_end
 *         required: false
 *         schema:
 *           type: string
 *           example: -10m
 *         description: End of the time range (RFC3339 timestamp or relative duration)
 *       - in: query
 *         name: pivot
 *         required: false
 *         schema:
 *           type: string
 *           example: '{"rowKey":["_time"],"columnKey":["_field"],"valueColumn":"_value"}'
 *         description: JSON string with pivot configuration. If columnKey includes "_field", returns actual field names from InfluxDB data.
 *     responses:
 *       '200':
 *         description: Available columns for renaming. If pivot columnKey includes "_field", returns actual field names from data. Otherwise returns builtin columns plus tag keys.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 columns:
 *                   type: array
 *                   items:
 *                     type: string
 *             example:
 *               columns: ["temperature", "humidity", "pressure"]
 *       '400':
 *         description: Missing required params
 *       '500':
 *         description: Server error while querying InfluxDB
 */
router.get('/rename-columns', async (req: Request, res: Response) => {
  const { bucket, measurements, time_start, time_end, pivot } = req.query;

  if (!bucket || !time_start) {
    return res.status(400).json({
      error: 'Missing required params: bucket or time range start',
    });
  }

  try {
    const params: RenameColumnsQueryParams = {
      bucket: bucket as string,
      measurements: measurements ? (measurements as string).split(',') : undefined,
      timeRange: { start: time_start as string, end: time_end as string | undefined },
      pivot: pivot ? JSON.parse(pivot as string) : undefined,
    };

    const result = await getRenameableColumns(params);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({
      code: 500,
      message: err?.message || 'Failed to retrieve renameable columns',
      success: false,
      details: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
});

export default router;
