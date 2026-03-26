import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import type {SubQueryState} from "~/components/QueryBuilder/types";
import {apiClient} from "../client";
import {QueryAPI} from "../query";
import type {
  BuildQueryRequest,
  ExecuteQueryRequest,
  ExecuteQueryResponse,
  TagValuesResponse,
} from "../types";

// Mock the apiClient
vi.mock("../client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const mockApiClient = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
};

describe("Query API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("getBuckets", () => {
    it("should fetch buckets successfully with direct array format", async () => {
      const mockResponse = ["bucket1", "bucket2", "bucket3"];

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getBuckets();

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/buckets");
      expect(result).toEqual(mockResponse);
    });

    it("should handle wrapped response format", async () => {
      const mockResponse = {
        buckets: ["bucket1", "bucket2"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getBuckets();

      expect(result).toEqual(["bucket1", "bucket2"]);
    });

    it("should handle data wrapper format", async () => {
      const mockResponse = {
        data: ["bucket1", "bucket2", "bucket3"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getBuckets();

      expect(result).toEqual(["bucket1", "bucket2", "bucket3"]);
    });

    it("should return empty array for unexpected format", async () => {
      const mockResponse = {unexpected: "format"};

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getBuckets();

      expect(result).toEqual([]);
    });
  });

  describe("getMeasurements", () => {
    it("should fetch measurements successfully", async () => {
      const mockResponse = ["measurement1", "measurement2"];

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getMeasurements("test-bucket");

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/measurements", {
        params: {bucket: "test-bucket"},
      });
      expect(result).toEqual(mockResponse);
    });

    it("should handle wrapped response format", async () => {
      const mockResponse = {
        measurements: ["measurement1", "measurement2"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getMeasurements("test-bucket");

      expect(result).toEqual(["measurement1", "measurement2"]);
    });
  });

  describe("getFields", () => {
    it("should fetch fields successfully", async () => {
      const mockResponse = [
        {
          field: "temperature",
          type: "float",
          operators: [">", ">=", "<", "<=", "==", "!="],
        },
        {
          field: "humidity",
          type: "int",
          operators: [">", ">=", "<", "<=", "==", "!="],
        },
      ];

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getFields("test-bucket", "test-measurement", "-1h");

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/fields", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
          time_end: undefined,
        },
      });
      expect(result).toEqual(mockResponse);
    });

    it("should handle wrapped response format", async () => {
      const mockResponse = {
        fields: [
          {
            field: "temperature",
            type: "float",
            operators: [">", ">=", "<", "<=", "==", "!="],
          },
        ],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getFields("test-bucket", "test-measurement", "-1h", "-10m");

      expect(result).toEqual([
        {
          field: "temperature",
          type: "float",
          operators: [">", ">=", "<", "<=", "==", "!="],
        },
      ]);
    });
  });

  describe("getTags", () => {
    it("should fetch tags successfully", async () => {
      const mockResponse = {
        tags: ["tag1", "tag2", "tag3"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getTags("test-bucket", "test-measurement", "-1h");

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/tag-keys", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
          time_end: undefined,
        },
      });
      expect(result).toEqual(["tag1", "tag2", "tag3"]);
    });

    it("should handle errors gracefully", async () => {
      mockApiClient.get.mockRejectedValue(new Error("Network error"));

      const result = await QueryAPI.getTags("test-bucket", "test-measurement", "-1h");

      expect(result).toEqual([]);
    });
  });

  describe("getTagValues", () => {
    it("should fetch tag values successfully", async () => {
      const mockResponse: TagValuesResponse = {
        key: "country",
        values: ["USA", "Canada", "Mexico"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getTagValues(
        "test-bucket",
        "test-measurement",
        "country",
        "-1h",
      );

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/tag-values", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          tag_key: "country",
          time_start: "-1h",
          time_end: undefined,
        },
      });
      expect(result).toEqual(["USA", "Canada", "Mexico"]);
    });

    it("should handle direct array response", async () => {
      const mockResponse = ["value1", "value2"];

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getTagValues("test-bucket", "test-measurement", "tag", "-1h");

      expect(result).toEqual(["value1", "value2"]);
    });

    it("should handle errors gracefully", async () => {
      mockApiClient.get.mockRejectedValue(new Error("Network error"));

      const result = await QueryAPI.getTagValues("test-bucket", "test-measurement", "tag", "-1h");

      expect(result).toEqual([]);
    });
  });

  describe("buildQuery", () => {
    it("should build a query successfully", async () => {
      const buildRequest: BuildQueryRequest = {
        bucket: "test-bucket",
        timeRange: {
          start: "-1h",
          end: "now()",
        },
        measurements: ["measurement1"],
        fieldNames: {
          include: ["field1", "field2"],
        },
      };

      const mockResponse = {
        fluxQuery:
          'from(bucket: "test-bucket") |> range(start: -1h, stop: now()) |> filter(fn: (r) => r._measurement == "measurement1")',
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.buildQuery(buildRequest);

      expect(mockApiClient.post).toHaveBeenCalledWith("/query/build", buildRequest, {
        signal: undefined,
      });
      expect(result).toEqual(mockResponse.fluxQuery);
    });

    it("should handle abort signal", async () => {
      const buildRequest: BuildQueryRequest = {
        bucket: "test-bucket",
        timeRange: {start: "-1h"},
      };

      const abortController = new AbortController();
      const signal = abortController.signal;

      mockApiClient.post.mockResolvedValue({
        data: {fluxQuery: "test query"},
      });

      await QueryAPI.buildQuery(buildRequest, signal);

      expect(mockApiClient.post).toHaveBeenCalledWith("/query/build", buildRequest, {signal});
    });
  });

  describe("executeQuery", () => {
    it("should execute a query successfully", async () => {
      const executeRequest: ExecuteQueryRequest = {
        fluxQuery: 'from(bucket: "test-bucket") |> range(start: -1h)',
        panelType: "timeseries",
      };

      const mockResponse: ExecuteQueryResponse = {
        success: true,
        embedUrl: "https://grafana.example.com/embed/dashboard/123",
        dashboardUid: "dashboard-123",
        panelId: 1,
        panelType: "timeseries",
        query: executeRequest.fluxQuery,
        message: "Query executed successfully",
        timestamp: "2024-01-01T00:00:00Z",
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.executeQuery(executeRequest);

      expect(mockApiClient.post).toHaveBeenCalledWith("/query/execute", executeRequest, {
        signal: undefined,
      });
      expect(result).toEqual(mockResponse);
    });

    it("should handle abort signal", async () => {
      const executeRequest: ExecuteQueryRequest = {
        fluxQuery: "test query",
        panelType: "table",
      };

      const abortController = new AbortController();
      const signal = abortController.signal;

      mockApiClient.post.mockResolvedValue({
        data: {success: true},
      });

      await QueryAPI.executeQuery(executeRequest, signal);

      expect(mockApiClient.post).toHaveBeenCalledWith("/query/execute", executeRequest, {signal});
    });
  });

  describe("executeFlux", () => {
    it("should execute flux with default panel type", async () => {
      const mockResponse: ExecuteQueryResponse = {
        success: true,
        panelType: "timeseries",
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.executeFlux("test flux query");

      expect(mockApiClient.post).toHaveBeenCalledWith(
        "/query/execute",
        {
          fluxQuery: "test flux query",
          panelType: "timeseries",
        },
        {signal: undefined},
      );
      expect(result).toEqual(mockResponse);
    });

    it("should execute flux with custom panel type", async () => {
      const mockResponse: ExecuteQueryResponse = {
        success: true,
        panelType: "table",
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.executeFlux("test flux query", "table");

      expect(mockApiClient.post).toHaveBeenCalledWith(
        "/query/execute",
        {
          fluxQuery: "test flux query",
          panelType: "table",
        },
        {signal: undefined},
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe("executeFluxWithPanel", () => {
    it("should execute flux with specific panel type", async () => {
      const mockResponse: ExecuteQueryResponse = {
        success: true,
        panelType: "gauge",
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.executeFluxWithPanel("test flux query", "gauge");

      expect(mockApiClient.post).toHaveBeenCalledWith(
        "/query/execute",
        {
          fluxQuery: "test flux query",
          panelType: "gauge",
        },
        {signal: undefined},
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe("buildUnionFlux", () => {
    it("should build union flux successfully", async () => {
      const subQueries: SubQueryState[] = [
        {
          id: "1",
          title: "title1",
          groupBy: [],
          viewType: "table",
          bucket: "bucket1",
          time: {kind: "relative" as const, value: "-1h"},
          measurement: "measurement1",
          fields: ["field1"],
          filters: [],
          tags: [],
        },
        {
          id: "2",
          title: "title2",
          groupBy: [],
          viewType: "table",
          bucket: "bucket2",
          time: {kind: "relative" as const, value: "-12h"},
          measurement: "measurement2",
          fields: ["field2"],
          filters: [],
          tags: [],
        },
      ];

      const mockResponse = {
        fluxQuery: "union(tables: [table1, table2])",
      };

      mockApiClient.post.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.buildUnionFlux(subQueries);

      expect(mockApiClient.post).toHaveBeenCalledWith(
        "/query/build",
        expect.objectContaining({
          bucket: "bucket1",
          subQueries: expect.arrayContaining([
            expect.objectContaining({
              bucket: "bucket2",
            }),
          ]),
          operation: "union",
        }),
        {signal: undefined},
      );
      expect(result).toEqual(mockResponse.fluxQuery);
    });

    it("should throw error for insufficient subqueries", async () => {
      const subQueries: SubQueryState[] = [
        {
          id: "1",
          title: "title1",
          groupBy: [],
          viewType: "table",
          bucket: "bucket1",
          time: {kind: "relative" as const, value: "-1h"},
          measurement: "measurement1",
          fields: ["field1"],
          filters: [],
          tags: [],
        },
      ];

      await expect(QueryAPI.buildUnionFlux(subQueries)).rejects.toThrow(
        "Union requires at least 2 subqueries",
      );
    });
  });

  describe("getRenameableColumns", () => {
    it("should fetch renameable columns without pivot", async () => {
      const mockResponse = {
        columns: ["_start", "_stop", "_time", "_value", "_field", "_measurement", "host", "region"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/rename-columns", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
        },
      });
      expect(result).toEqual(mockResponse.columns);
    });

    it("should fetch renameable columns with pivot on _field", async () => {
      const mockResponse = {
        columns: [
          "_start",
          "_stop",
          "_time",
          "_value",
          "_field",
          "_measurement",
          "host",
          "region",
          "temperature",
          "humidity",
          "pressure",
        ],
      };

      const pivotConfig = {
        rowKey: ["_time"],
        columnKey: ["_field"],
        valueColumn: "_value",
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getRenameableColumns(
        "test-bucket",
        "test-measurement",
        "-1h",
        "-10m",
        pivotConfig,
      );

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/rename-columns", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
          time_end: "-10m",
          pivot: JSON.stringify(pivotConfig),
        },
      });
      expect(result).toEqual(mockResponse.columns);
    });

    it("should fetch renameable columns with pivot on other columns", async () => {
      const mockResponse = {
        columns: ["_start", "_stop", "_time", "_value", "_field", "_measurement", "host", "region"],
      };

      const pivotConfig = {
        rowKey: ["_time"],
        columnKey: ["host"],
        valueColumn: "_value",
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getRenameableColumns(
        "test-bucket",
        "test-measurement",
        "-1h",
        undefined,
        pivotConfig,
      );

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/rename-columns", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
          pivot: JSON.stringify(pivotConfig),
        },
      });
      expect(result).toEqual(mockResponse.columns);
    });

    it("should handle direct array response format", async () => {
      const mockResponse = ["column1", "column2", "column3"];

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      const result = await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(result).toEqual(mockResponse);
    });

    it("should handle errors gracefully and return empty array", async () => {
      mockApiClient.get.mockRejectedValue(new Error("Network error"));

      const result = await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(result).toEqual([]);
    });

    it("should handle empty response gracefully", async () => {
      mockApiClient.get.mockResolvedValue({
        data: {},
      });

      const result = await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(result).toEqual([]);
    });

    it("should handle null response gracefully", async () => {
      mockApiClient.get.mockResolvedValue({
        data: null,
      });

      const result = await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(result).toEqual([]);
    });

    it("should not include time_end if not provided", async () => {
      const mockResponse = {
        columns: ["_time", "_value", "_field"],
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      await QueryAPI.getRenameableColumns("test-bucket", "test-measurement", "-1h");

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/rename-columns", {
        params: {
          bucket: "test-bucket",
          measurements: "test-measurement",
          time_start: "-1h",
        },
      });
    });

    it("should serialize pivot config correctly", async () => {
      const mockResponse = {
        columns: ["temperature", "humidity"],
      };

      const pivotConfig = {
        rowKey: ["_time", "_measurement"],
        columnKey: ["_field", "host"],
        valueColumn: "_value",
      };

      mockApiClient.get.mockResolvedValue({
        data: mockResponse,
      });

      await QueryAPI.getRenameableColumns(
        "test-bucket",
        "test-measurement",
        "-1h",
        "-10m",
        pivotConfig,
      );

      expect(mockApiClient.get).toHaveBeenCalledWith("/query/rename-columns", {
        params: expect.objectContaining({
          pivot: JSON.stringify(pivotConfig),
        }),
      });
    });
  });
});
