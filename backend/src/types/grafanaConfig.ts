export type PanelType =
  | 'timeseries'
  | 'heatmap'
  | 'histogram'
  | 'stat'
  | 'gauge'
  | 'bargauge'
  | 'barchart'
  | 'table';

// Common configuration constants
const COMMON_CONFIG = {
  schemaVersion: 36,
  version: 1,
  links: [],
  repeat: null,
  repeatDirection: 'h' as const,
  repeatPanelId: null,
  maxDataPoints: 100,
  interval: '',
  timeFrom: null,
  timeShift: null,
  transparent: false,
};

const COMMON_FIELD_CONFIG = {
  color: { mode: 'palette-classic' as const },
  mappings: [],
  thresholds: {
    steps: [
      { color: 'green', value: null },
      { color: 'red', value: 80 },
    ],
  },
};

// 기본 패널 설정 생성 함수
export function createBasePanelConfig(dataSourceUid: string, fluxQuery: string) {
  return {
    datasource: { uid: dataSourceUid },
    targets: [
      {
        refId: 'A',
        query: fluxQuery,
        queryType: 'flux',
        rawQuery: true,
      },
    ],
    gridPos: { h: 8, w: 12, x: 0, y: 0 },
    ...COMMON_CONFIG,
  };
}

// 패널 타입별 설정 생성
export function getPanelConfig(type: PanelType, dataSourceUid: string, fluxQuery: string) {
  const baseConfig = createBasePanelConfig(dataSourceUid, fluxQuery);

  const configs = {
    timeseries: {
      ...baseConfig,
      title: 'Time Series Chart',
      type: 'timeseries',
      fieldConfig: {
        defaults: {
          custom: {
            drawStyle: 'line',
            lineInterpolation: 'linear',
            barAlignment: 0,
            lineWidth: 1,
            fillOpacity: 10,
            gradientMode: 'none',
            spanNulls: false,
            insertNulls: false,
            showPoints: 'auto',
            pointSize: 5,
            stacking: { mode: 'none', group: 'A' },
            axisPlacement: 'auto',
            axisLabel: '',
            scaleDistribution: { type: 'linear' },
            hideFrom: { legend: false, tooltip: false, vis: false },
            thresholdsStyle: { mode: 'off' },
          },
          ...COMMON_FIELD_CONFIG,
          unit: 'short',
        },
        overrides: [],
      },
      options: {
        legend: { displayMode: 'list', placement: 'bottom' },
        tooltip: { mode: 'single' },
        stacking: { mode: 'none', group: 'A' },
      },
    },

    heatmap: {
      ...baseConfig,
      title: 'Heatmap',
      type: 'heatmap',
      fieldConfig: {
        defaults: {
          custom: { hideFrom: { legend: false, tooltip: false, vis: false } },
          ...COMMON_FIELD_CONFIG,
        },
        overrides: [],
      },
      options: {
        calculate: false,
        calculation: {},
        cellGap: 2,
        cellValues: {},
        color: { mode: 'spectrum', scheme: 'Oranges', fill: 'dark-orange', exponent: 0.5 },
        exponentFormat: 'none',
        filterValues: { le: 1e-9 },
        legend: { show: false },
        rowsFrame: { layout: 'auto' },
        tooltip: { show: true, yHistogram: false },
        yAxis: { axisPlacement: 'left', reverse: false, unit: 'short' },
      },
    },

    histogram: {
      ...baseConfig,
      title: 'Histogram',
      type: 'histogram',
      fieldConfig: {
        defaults: {
          custom: { hideFrom: { legend: false, tooltip: false, vis: false } },
          ...COMMON_FIELD_CONFIG,
        },
        overrides: [],
      },
      options: {
        bucketOffset: 0,
        bucketSize: 10,
        combine: false,
        legend: { show: false },
        tooltip: { show: true },
      },
    },

    stat: {
      ...baseConfig,
      title: 'Stat Panel',
      type: 'stat',
      fieldConfig: {
        defaults: { ...COMMON_FIELD_CONFIG, unit: 'short' },
        overrides: [],
      },
      options: {
        reduceOptions: { values: false, calcs: ['lastNotNull'], fields: '' },
        orientation: 'auto',
        textMode: 'auto',
        colorMode: 'value',
        graphMode: 'area',
        justifyMode: 'auto',
      },
    },

    gauge: {
      ...baseConfig,
      title: 'Gauge',
      type: 'gauge',
      fieldConfig: {
        defaults: {
          ...COMMON_FIELD_CONFIG,
          thresholds: {
            steps: [
              { color: 'green', value: null },
              { color: 'yellow', value: 50 },
              { color: 'red', value: 80 },
            ],
          },
          unit: 'short',
        },
        overrides: [],
      },
      options: {
        reduceOptions: { values: false, calcs: ['lastNotNull'], fields: '' },
        orientation: 'auto',
        displayMode: 'gradient-gauge',
        showThresholdLabels: false,
        showThresholdMarkers: true,
      },
    },

    bargauge: {
      ...baseConfig,
      title: 'Bar Gauge',
      type: 'bargauge',
      fieldConfig: {
        defaults: { ...COMMON_FIELD_CONFIG, unit: 'short' },
        overrides: [],
      },
      options: {
        reduceOptions: { values: false, calcs: ['lastNotNull'], fields: '' },
        orientation: 'horizontal',
        displayMode: 'gradient-gauge',
        showUnfilled: true,
      },
    },

    barchart: {
      ...baseConfig,
      title: 'Bar Chart',
      type: 'barchart',
      fieldConfig: {
        defaults: { ...COMMON_FIELD_CONFIG, unit: 'short' },
        overrides: [],
      },
      options: {
        orientation: 'horizontal',
        xTickLabelRotation: 0,
        xTickLabelMaxLength: 0,
        showValue: 'auto',
        legend: { show: false },
      },
    },

    table: {
      ...baseConfig,
      title: 'Table',
      type: 'table',
      fieldConfig: {
        defaults: {
          ...COMMON_FIELD_CONFIG,
          custom: { align: 'auto', displayMode: 'auto', inspect: false },
        },
        overrides: [],
      },
      options: {
        showHeader: true,
        sortBy: [{ displayName: 'Time', desc: true }],
      },
    },
  };

  return configs[type] || configs.timeseries;
}
