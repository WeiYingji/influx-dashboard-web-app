#!/usr/bin/env node

/**
 * Integration Test Runner for Folder and Query APIs
 *
 * This script demonstrates the integration between the frontend API client
 * and the backend folder and query routes.
 *
 * Run with: npm run test:integration
 */

import {afterAll, beforeAll, describe, expect, it} from "vitest";
import {FolderAPI} from "../folder";
import {QueryAPI} from "../query";
import type {
  BuildQueryRequest,
  CreateFolderRequest,
  CreateQueryRequest,
  ExecuteQueryRequest,
} from "../types";

// Mock data for testing
const mockFolderData: CreateFolderRequest = {
  name: "Test Folder - " + Math.random().toString(36).substring(2, 15),
  parentId: "",
  sortOrder: 1,
};

const mockQueryData: CreateQueryRequest = {
  name: "Test Query",
  description: "A test query for integration testing",
  sql: 'from(bucket: "test-bucket") |> range(start: -1h) |> filter(fn: (r) => r._measurement == "test")',
  params: {testParam: "testValue"},
};

const mockBuildRequest: BuildQueryRequest = {
  bucket: "test-bucket",
  timeRange: {
    start: "-1h",
    end: "now()",
  },
  measurements: ["test-measurement"],
  fieldNames: {
    include: ["field1", "field2"],
  },
};

const mockExecuteRequest: ExecuteQueryRequest = {
  fluxQuery: 'from(bucket: "test-bucket") |> range(start: -1h) |> yield(name: "test")',
  panelType: "timeseries",
};

const runIntegration = process.env.VITE_RUN_INTEGRATION === "true";
const maybeDescribe = runIntegration ? describe : describe.skip;

// Make backend base URL configurable via env when running integration tests
// Also allow providing a pre-issued JWT to exercise protected routes
const backendUrl = process.env.VITE_API_BASE_URL || "";
const testJwt = process.env.VITE_TEST_JWT || "";

maybeDescribe("API Integration Tests", () => {
  let createdFolderId: string;
  let createdQueryId: string;

  beforeAll(async () => {
    if (!backendUrl) {
      throw new Error("VITE_API_BASE_URL is required for integration tests");
    }
    // Set API base url for axios client usage at runtime (for safety in case of dynamic reads)
    // (globalThis as any).importMeta = {env: {VITE_API_BASE_URL: backendUrl}};
    // Provide token if available
    // if (testJwt) {
    //   localStorage.setItem("auth_token", testJwt);
    // }
  });

  afterAll(async () => {});

  (testJwt ? describe : describe.skip)("Folder API Integration", () => {
    it("should create a folder successfully", async () => {
      const folder = await FolderAPI.createFolder(mockFolderData);
      expect(folder).toBeDefined();
      expect(folder.name).toBe(mockFolderData.name);
      const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(folder.id).toMatch(uuidV4Regex);
      expect(folder.sortOrder).toBe(mockFolderData.sortOrder);
      createdFolderId = folder.id;
    });

    it("should get folder children", async () => {
      try {
        const children = await FolderAPI.getFolderChildren("root", true);
        expect(children).toBeDefined();
        expect(children.folder).toBeDefined();
        expect(Array.isArray(children.children)).toBe(true);
        expect(Array.isArray(children.queries)).toBe(true);
        console.log(
          `✅ Retrieved folder children: ${children.children.length} folders, ${children.queries.length} queries`,
        );
      } catch (error) {
        console.error("❌ Failed to get folder children:", error);
        throw error;
      }
    });

    it("should update a folder", async () => {
      if (!createdFolderId) {
        return;
      }

      const updatedFolder = await FolderAPI.updateFolder(createdFolderId, {
        name: "Updated Test Folder",
        sortOrder: 2,
      });
      expect(updatedFolder).toBeDefined();
      expect(updatedFolder.name).toBe("Updated Test Folder");
      expect(updatedFolder.sortOrder).toBe(2);
    });

    it("should create a query in a folder", async () => {
      if (!createdFolderId) {
        console.log("⏭️ Skipping query creation test - no folder created");
        return;
      }

      try {
        const query = await FolderAPI.createQuery(createdFolderId, mockQueryData);
        expect(query).toBeDefined();
        expect(query.name).toBe(mockQueryData.name);
        expect(query.sql).toBe(mockQueryData.sql);
        expect(query.folderId).toBe(createdFolderId);
        createdQueryId = query.id;
        console.log(`✅ Created query: ${query.name} (ID: ${query.id})`);
      } catch (error) {
        console.error("❌ Failed to create query:", error);
        throw error;
      }
    });

    it("should get queries in a folder", async () => {
      if (!createdFolderId) {
        console.log("⏭️ Skipping get queries test - no folder created");
        return;
      }

      try {
        const queries = await FolderAPI.getQueries(createdFolderId);
        expect(Array.isArray(queries)).toBe(true);
        console.log(`✅ Retrieved ${queries.length} queries from folder`);
      } catch (error) {
        console.error("❌ Failed to get queries:", error);
        throw error;
      }
    });

    it("should get a single query by ID", async () => {
      if (!createdQueryId) {
        console.log("⏭️ Skipping get query test - no query created");
        return;
      }

      try {
        const query = await FolderAPI.getQuery(createdQueryId);
        expect(query).toBeDefined();
        expect(query.id).toBe(createdQueryId);
        expect(query.name).toBe(mockQueryData.name);
        console.log(`✅ Retrieved query: ${query.name}`);
      } catch (error) {
        console.error("❌ Failed to get query:", error);
        throw error;
      }
    });

    it("should update a query", async () => {
      if (!createdFolderId || !createdQueryId) {
        console.log("⏭️ Skipping query update test - no query created");
        return;
      }

      try {
        const updatedQuery = await FolderAPI.updateQuery(createdFolderId, createdQueryId, {
          name: "Updated Test Query",
          description: "Updated description",
        });
        expect(updatedQuery).toBeDefined();
        expect(updatedQuery.name).toBe("Updated Test Query");
        expect(updatedQuery.description).toBe("Updated description");
        console.log(`✅ Updated query: ${updatedQuery.name}`);
      } catch (error) {
        console.error("❌ Failed to update query:", error);
        throw error;
      }
    });

    it("should move a query to another folder", async () => {
      if (!createdQueryId) {
        console.log("⏭️ Skipping query move test - no query created");
        return;
      }

      try {
        const movedQuery = await FolderAPI.moveQuery(createdQueryId, {
          newFolderId: "root",
        });
        expect(movedQuery).toBeDefined();
        // Assert that folderId is a valid UUID (uuid v4 regex)
        expect(typeof movedQuery.folderId).toBe("string");
        // You may use a regex or leverage a UUID validation library for more robustness
        const uuidV4Regex =
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        expect(movedQuery.folderId).toMatch(uuidV4Regex);
        console.log(`✅ Moved query to root folder`);
      } catch (error) {
        console.error("❌ Failed to move query:", error);
        throw error;
      }
    });

    it("should delete a query", async () => {
      if (!createdQueryId) {
        console.log("⏭️ Skipping query deletion test - no query created");
        return;
      }

      try {
        await FolderAPI.deleteQuery(createdQueryId);
        console.log(`✅ Deleted query: ${createdQueryId}`);
      } catch (error) {
        console.error("❌ Failed to delete query:", error);
        throw error;
      }
    });

    it("should delete a folder", async () => {
      if (!createdFolderId) {
        console.log("⏭️ Skipping folder deletion test - no folder created");
        return;
      }

      try {
        await FolderAPI.deleteFolder(createdFolderId);
        console.log(`✅ Deleted folder: ${createdFolderId}`);
      } catch (error) {
        console.error("❌ Failed to delete folder:", error);
        throw error;
      }
    });
  });

  describe("Query API Integration", () => {
    it("should get buckets", async () => {
      try {
        const buckets = await QueryAPI.getBuckets();
        expect(Array.isArray(buckets)).toBe(true);
        console.log(`✅ Retrieved ${buckets.length} buckets: ${buckets.join(", ")}`);
      } catch (error) {
        console.error("❌ Failed to get buckets:", error);
        throw error;
      }
    });

    it("should get measurements for a bucket", async () => {
      try {
        const buckets = await QueryAPI.getBuckets();
        if (!buckets || buckets.length === 0) {
          console.log("⏭️ Skipping measurements test - no buckets available");
          return;
        }
        const bucket = buckets[0];

        const measurements = await QueryAPI.getMeasurements(bucket);
        expect(Array.isArray(measurements)).toBe(true);
        console.log(`✅ Retrieved ${measurements.length} measurements for test-bucket`);
      } catch (error) {
        console.error("❌ Failed to get measurements:", error);
        throw error;
      }
    });

    it("should get fields for a bucket and measurement", async () => {
      try {
        const buckets = await QueryAPI.getBuckets();
        if (!buckets || buckets.length === 0) {
          console.log("⏭️ Skipping fields test - no buckets available");
          return;
        }
        const bucket = buckets[0];

        const measurements = await QueryAPI.getMeasurements(bucket);
        if (!measurements || measurements.length === 0) {
          console.log("⏭️ Skipping fields test - no measurements in bucket");
          return;
        }
        const measurement = measurements[0];

        const fields = await QueryAPI.getFields(bucket, measurement, "-1h");
        expect(Array.isArray(fields)).toBe(true);
        console.log(`✅ Retrieved ${fields.length} fields for test-measurement`);
      } catch (error) {
        console.error("❌ Failed to get fields:", error);
        throw error;
      }
    });

    it("should get tags for a bucket and measurement", async () => {
      try {
        const tags = await QueryAPI.getTags("test-bucket", "test-measurement", "-1h");
        expect(Array.isArray(tags)).toBe(true);
        console.log(`✅ Retrieved ${tags.length} tags for test-measurement`);
      } catch (error) {
        console.error("❌ Failed to get tags:", error);
        throw error;
      }
    });

    it("should get tag values for a specific tag", async () => {
      try {
        const tagValues = await QueryAPI.getTagValues(
          "test-bucket",
          "test-measurement",
          "country",
          "-1h",
        );
        expect(Array.isArray(tagValues)).toBe(true);
        console.log(`✅ Retrieved ${tagValues.length} values for country tag`);
      } catch (error) {
        console.error("❌ Failed to get tag values:", error);
        throw error;
      }
    });

    it("should build a Flux query", async () => {
      try {
        const fluxQuery = await QueryAPI.buildQuery(mockBuildRequest);
        expect(typeof fluxQuery).toBe("string");
        expect(fluxQuery).toContain("from(bucket:");
        expect(fluxQuery).toContain("range(start:");
        console.log(`✅ Built Flux query: ${fluxQuery.substring(0, 100)}...`);
      } catch (error) {
        console.error("❌ Failed to build Flux query:", error);
        throw error;
      }
    });

    it("should execute a Flux query", async () => {
      try {
        const result = await QueryAPI.executeQuery(mockExecuteRequest);
        expect(result).toBeDefined();
        expect(typeof result.success).toBe("boolean");
        console.log(`✅ Executed Flux query: success=${result.success}`);
      } catch (error) {
        console.error("❌ Failed to execute Flux query:", error);
        throw error;
      }
    });
  });
});

// Export for use in other test files
export {mockBuildRequest, mockExecuteRequest, mockFolderData, mockQueryData};
