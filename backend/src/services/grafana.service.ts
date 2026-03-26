import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { PanelType, getPanelConfig } from '../types/grafanaConfig';

export class GrafanaService {
  private static readonly GRAFANA_CONSTANTS = {
    ORG_ID: '1',
    REFRESH_INTERVAL: '5s',
    SCHEMA_VERSION: 36,
    DEFAULT_VERSION: 0,
    DEFAULT_TIME_RANGE: { from: 'now-1h', to: 'now' },
  } as const;

  private baseUrl: string;
  private apiKey: string;
  private dataSourceUid: string | null = null;
  private dataSourceName: string;

  constructor() {
    this.baseUrl = process.env.GRAFANA_URL || 'http://grafana:3000';
    this.apiKey = this.getApiKey();
    this.dataSourceName = process.env.GRAFANA_DATASOURCE_NAME || 'InfluxDB';
  }

  private getApiKey(): string {
    // Try to read from .env file first
    const envPath = path.join(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      const apiKeyMatch = envContent.match(/^GRAFANA_API_KEY=(.+)$/m);
      if (apiKeyMatch) {
        return apiKeyMatch[1].trim();
      }
    }

    // Fallback to process.env
    return process.env.GRAFANA_API_KEY || '';
  }

  private getAuthHeaders() {
    return { Authorization: `Bearer ${this.apiKey}` };
  }

  // Main method to process query and create embed
  async processQuery(fluxQuery: string, panelType: PanelType) {
    try {
      // Data Source Check/Create
      if (!this.dataSourceUid) {
        this.dataSourceUid = await this.getExistingDataSource();

        if (!this.dataSourceUid) {
          this.dataSourceUid = await this.createDataSource();
        }

        if (!this.dataSourceUid) {
          throw new Error('Failed to get or create data source');
        }
      }

      // Create Panel
      const { dashboardUid, panelId, dashboardTitle } = await this.createPanel(
        this.dataSourceUid,
        fluxQuery,
        panelType,
      );

      // Generate Embed URL
      const embedUrl = this.getEmbedUrl(dashboardUid, panelId, fluxQuery, dashboardTitle);

      // Complete response structure
      return {
        success: true,
        embedUrl,
        dashboardUid,
        panelId,
        panelType,
        query: fluxQuery,
        message: 'Grafana panel created successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      console.error('Grafana panel creation failed:', err);
      throw err;
    }
  }

  // Method to get existing data source
  private async getExistingDataSource() {
    try {
      // Get all data sources
      const response = await axios.get(`${this.baseUrl}/api/datasources`, {
        headers: this.getAuthHeaders(),
      });

      // Find the data source with the name 'InfluxDB'
      const dataSource = response.data.find(
        (ds: any) => ds.type === 'influxdb' && ds.name === this.dataSourceName,
      );

      // Return the data source UID
      return dataSource ? dataSource.uid : null;
    } catch (err) {
      console.error('Failed to get existing InfluxDB data source:', err);
      return null;
    }
  }

  // Method to create data source
  private async createDataSource() {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/datasources`,
        {
          type: 'influxdb',
          name: this.dataSourceName,
          access: 'proxy',
          url: process.env.INFLUXDB_URL || 'http://influxdb:8086',

          jsonData: {
            tlsSkipVerify: process.env.NODE_ENV === 'development' ? true : false,
            // InfluxDB configuration
            version: 'Flux',
            organization: process.env.INFLUXDB_ORG || 'myorg',
            defaultBucket: process.env.INFLUXDB_BUCKET || 'mybucket',
          },

          secureJsonData: {
            // InfluxDB requires both token and Basic Auth
            token: process.env.INFLUXDB_TOKEN || '',
            username: process.env.DOCKER_INFLUXDB_INIT_USERNAME || 'admin',
            password: process.env.DOCKER_INFLUXDB_INIT_PASSWORD || 'adminpassword',
          },
        },

        {
          headers: this.getAuthHeaders(),
        },
      );
      return response.data.uid || response.data.id;
    } catch (err) {
      console.error('Failed to create InfluxDB data source:', err);
      throw err;
    }
  }

  // Create dashboard and panel in one go
  async createPanel(dataSourceUid: string, fluxQuery: string, panelType: PanelType) {
    try {
      // Dashboard creation
      const dashboardResponse = await axios.post(
        `${this.baseUrl}/api/dashboards/db`,
        {
          dashboard: {
            id: null,
            uid: null,
            title: `Query Dashboard ${Date.now()}`,
            tags: [],
            style: 'dark',
            timezone: 'browser',
            panels: [],
            time: GrafanaService.GRAFANA_CONSTANTS.DEFAULT_TIME_RANGE,
            refresh: GrafanaService.GRAFANA_CONSTANTS.REFRESH_INTERVAL,
            schemaVersion: GrafanaService.GRAFANA_CONSTANTS.SCHEMA_VERSION,
            version: GrafanaService.GRAFANA_CONSTANTS.DEFAULT_VERSION,
            links: [],
            editable: false,
            hideControls: true,
            graphTooltip: 0,
            timepicker: {},
            templating: { list: [] },
            annotations: { list: [] },
            fiscalYearStartMonth: 0,
          },
          overwrite: false,
        },
        {
          headers: this.getAuthHeaders(),
        },
      );

      // Dashboard data
      const dashboard = dashboardResponse.data;

      // Panel configuration
      const panelConfig = getPanelConfig(panelType, dataSourceUid, fluxQuery);

      // Add panel to dashboard
      dashboard.panels = [];
      dashboard.title = `Query Dashboard ${Date.now()}`;
      dashboard.panels.push(panelConfig);

      // Update dashboard
      const updateResponse = await axios.post(
        `${this.baseUrl}/api/dashboards/db`,
        {
          dashboard,
          overwrite: true,
        },
        {
          headers: this.getAuthHeaders(),
        },
      );

      // Extract panel information from response
      return this.extractPanelInfo(updateResponse, dashboard);
    } catch (err) {
      console.error('Panel creation failed:', err);
      throw err;
    }
  }

  // Extract panel information from Grafana API response
  private extractPanelInfo(updateResponse: any, dashboard: any) {
    const dashboardData = updateResponse.data.dashboard || updateResponse.data;

    return {
      dashboardUid: dashboardData.uid || dashboard.uid,
      panelId: dashboardData.panels?.[0]?.id || 1,
      dashboardTitle: dashboardData.title || dashboard.title,
    };
  }

  // Generate embed URL for iframe
  getEmbedUrl(dashboardUid: string, panelId: number, fluxQuery?: string, dashboardTitle?: string): string {
    // Use Grafana official embed URL format
    const now = Date.now();
    const { from, to } = fluxQuery
      ? this.extractTimeRange(fluxQuery, now)
      : { from: now - 60 * 60 * 1000, to: now };

    const params = new URLSearchParams({
      orgId: GrafanaService.GRAFANA_CONSTANTS.ORG_ID,
      from: from.toString(),
      to: to.toString(),
      panelId: panelId.toString(),
    });

    const slug = this.generateSlug(dashboardTitle || 'query-dashboard');

    // Use localhost for frontend access instead of internal Docker network
    const frontendGrafanaUrl = process.env.GRAFANA_FRONTEND_URL || 'http://localhost:3000';
    // Grafana official format: /d-solo/{uid}?params
    return `${frontendGrafanaUrl}/d-solo/${dashboardUid}/${slug}?${params.toString()}`;
  }

  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '') // Remove special characters except spaces and hyphens
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
      .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
  }

  private extractTimeRange(fluxQuery: string, baseTime: number): { from: number; to: number } {
    try {
      const rangeMatch = fluxQuery.match(/range\(start:\s*([^,)]+)(?:,\s*stop:\s*([^)]+))?\)/);
      if (!rangeMatch) return { from: baseTime - 60 * 60 * 1000, to: baseTime };

      const startStr = rangeMatch[1].replace(/['"]/g, '');
      const stopStr = rangeMatch[2]?.replace(/['"]/g, '') || 'now';

      console.log('Start String:', startStr);
      console.log('Stop String:', stopStr);

      const start = this.parseTime(startStr, baseTime);
      const stop = this.parseTime(stopStr, baseTime);

      return { from: start, to: stop };
    } catch (err) {
      console.error('Time range extraction failed:', err);
      return { from: baseTime - 60 * 60 * 1000, to: baseTime };
    }
  }

  private parseTime(timeStr: string, baseTime: number): number {
    if (timeStr === 'now') return baseTime;

    if (timeStr.includes('T') && timeStr.includes('Z')) {
      return new Date(timeStr).getTime();
    }

    const match = timeStr.match(/^(-?\d+)([smhd])$/);
    if (!match) return baseTime;

    const [, value, unit] = match;
    const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

    return baseTime + parseInt(value) * multipliers[unit as keyof typeof multipliers];
  }

  // Additional parameters for iframe embedding
  async validateEmbedAccess(dashboardUid: string): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/dashboards/uid/${dashboardUid}`, {
        headers: this.getAuthHeaders(),
      });

      // Check if dashboard exists and is accessible
      return response.status === 200;
    } catch (err) {
      console.error('Dashboard access validation failed:', err);
      return false;
    }
  }
}
