import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {apiClient} from "../client";
import {folderApi, FolderAPI} from "../folder";
import type {
  CreateFolderRequest,
  CreateQueryRequest,
  FolderChildrenResponse,
  FolderDTO,
  MoveFolderRequest,
  MoveQueryRequest,
  QueryDTO,
  UpdateFolderRequest,
  UpdateQueryRequest,
} from "../types";

// Mock the apiClient
vi.mock("../client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockApiClient = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  patch: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

describe("Folder API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("getFolderChildren", () => {
    it("should fetch folder children successfully", async () => {
      const mockResponse: FolderChildrenResponse = {
        folder: {
          id: "folder-1",
          name: "Test Folder",
          isRoot: false,
          parentId: "root",
          sortOrder: 0,
          ownerId: "user-1",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
        children: [],
        queries: [],
      };

      mockApiClient.get.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.getFolderChildren("folder-1");

      expect(mockApiClient.get).toHaveBeenCalledWith("/folders/folder-1/children", {
        params: {includeQueries: true},
      });
      expect(result).toEqual(mockResponse);
    });

    it("should use default parameters when not provided", async () => {
      const mockResponse: FolderChildrenResponse = {
        folder: {
          id: "root",
          name: "__ROOT__",
          isRoot: true,
          parentId: null,
          sortOrder: 0,
          ownerId: "user-1",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
        children: [],
        queries: [],
      };

      mockApiClient.get.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.getFolderChildren();

      expect(mockApiClient.get).toHaveBeenCalledWith("/folders/root/children", {
        params: {includeQueries: true},
      });
      expect(result).toEqual(mockResponse);
    });
  });

  describe("createFolder", () => {
    it("should create a folder successfully", async () => {
      const createRequest: CreateFolderRequest = {
        name: "New Folder",
        parentId: "parent-folder",
        sortOrder: 1,
      };

      const mockResponse: FolderDTO = {
        id: "new-folder-id",
        name: "New Folder",
        isRoot: false,
        parentId: "parent-folder",
        sortOrder: 1,
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };

      mockApiClient.post.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.createFolder(createRequest);

      expect(mockApiClient.post).toHaveBeenCalledWith("/folders", createRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("updateFolder", () => {
    it("should update a folder successfully", async () => {
      const updateRequest: UpdateFolderRequest = {
        name: "Updated Folder",
        sortOrder: 2,
      };

      const mockResponse: FolderDTO = {
        id: "folder-1",
        name: "Updated Folder",
        isRoot: false,
        parentId: "parent-folder",
        sortOrder: 2,
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-02T00:00:00Z",
      };

      mockApiClient.patch.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.updateFolder("folder-1", updateRequest);

      expect(mockApiClient.patch).toHaveBeenCalledWith("/folders/folder-1", updateRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("deleteFolder", () => {
    it("should delete a folder successfully", async () => {
      mockApiClient.delete.mockResolvedValue({});

      await folderApi.deleteFolder("folder-1");

      expect(mockApiClient.delete).toHaveBeenCalledWith("/folders/folder-1");
    });
  });

  describe("moveFolder", () => {
    it("should move a folder successfully", async () => {
      const moveRequest: MoveFolderRequest = {
        newParentId: "new-parent-folder",
      };

      const mockResponse: FolderDTO = {
        id: "folder-1",
        name: "Moved Folder",
        isRoot: false,
        parentId: "new-parent-folder",
        sortOrder: 0,
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-02T00:00:00Z",
      };

      mockApiClient.put.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.moveFolder("folder-1", moveRequest);

      expect(mockApiClient.put).toHaveBeenCalledWith("/folders/folder-1/move", moveRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("createQuery", () => {
    it("should create a query in a folder successfully", async () => {
      const createRequest: CreateQueryRequest = {
        name: "Test Query",
        description: "A test query",
        sql: "SELECT * FROM test",
        params: {param1: "value1"},
      };

      const mockResponse: QueryDTO = {
        id: "query-1",
        name: "Test Query",
        description: "A test query",
        sql: "SELECT * FROM test",
        params: {param1: "value1"},
        folderId: "folder-1",
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };

      mockApiClient.post.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.createQuery("folder-1", createRequest);

      expect(mockApiClient.post).toHaveBeenCalledWith("/folders/folder-1/queries", createRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("createQueryInRoot", () => {
    it("should create a query in virtual root successfully", async () => {
      const createRequest: CreateQueryRequest = {
        name: "Root Query",
        sql: "SELECT * FROM root",
      };

      const mockResponse: QueryDTO = {
        id: "query-2",
        name: "Root Query",
        description: null,
        sql: "SELECT * FROM root",
        params: {},
        folderId: "root",
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };

      mockApiClient.post.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.createQueryInRoot(createRequest);

      expect(mockApiClient.post).toHaveBeenCalledWith("/folders/queries", createRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("getQueries", () => {
    it("should get queries in a folder successfully", async () => {
      const mockResponse: QueryDTO[] = [
        {
          id: "query-1",
          name: "Query 1",
          description: "First query",
          sql: "SELECT * FROM table1",
          params: {},
          folderId: "folder-1",
          ownerId: "user-1",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
        {
          id: "query-2",
          name: "Query 2",
          description: "Second query",
          sql: "SELECT * FROM table2",
          params: {},
          folderId: "folder-1",
          ownerId: "user-1",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
      ];

      mockApiClient.get.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.getQueries("folder-1");

      expect(mockApiClient.get).toHaveBeenCalledWith("/folders/folder-1/queries");
      expect(result).toEqual(mockResponse);
    });
  });

  describe("getQuery", () => {
    it("should get a single query by ID successfully", async () => {
      const mockResponse: QueryDTO = {
        id: "query-1",
        name: "Test Query",
        description: "A test query",
        sql: "SELECT * FROM test",
        params: {},
        folderId: "folder-1",
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };

      mockApiClient.get.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.getQuery("query-1");

      expect(mockApiClient.get).toHaveBeenCalledWith("/folders/queries/query-1");
      expect(result).toEqual(mockResponse);
    });
  });

  describe("updateQuery", () => {
    it("should update a query successfully", async () => {
      const updateRequest: UpdateQueryRequest = {
        name: "Updated Query",
        description: "Updated description",
        sql: "SELECT * FROM updated",
      };

      const mockResponse: QueryDTO = {
        id: "query-1",
        name: "Updated Query",
        description: "Updated description",
        sql: "SELECT * FROM updated",
        params: {},
        folderId: "folder-1",
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-02T00:00:00Z",
      };

      mockApiClient.put.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.updateQuery("folder-1", "query-1", updateRequest);

      expect(mockApiClient.put).toHaveBeenCalledWith(
        "/folders/folder-1/queries/query-1",
        updateRequest,
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe("deleteQuery", () => {
    it("should delete a query successfully", async () => {
      mockApiClient.delete.mockResolvedValue({});

      await folderApi.deleteQuery("query-1");

      expect(mockApiClient.delete).toHaveBeenCalledWith("/folders/queries/query-1");
    });
  });

  describe("moveQuery", () => {
    it("should move a query to another folder successfully", async () => {
      const moveRequest: MoveQueryRequest = {
        newFolderId: "new-folder",
      };

      const mockResponse: QueryDTO = {
        id: "query-1",
        name: "Moved Query",
        description: "A moved query",
        sql: "SELECT * FROM test",
        params: {},
        folderId: "new-folder",
        ownerId: "user-1",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-02T00:00:00Z",
      };

      mockApiClient.put.mockResolvedValue({
        data: {data: mockResponse},
      });

      const result = await folderApi.moveQuery("query-1", moveRequest);

      expect(mockApiClient.put).toHaveBeenCalledWith("/folders/queries/query-1/move", moveRequest);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("FolderAPI convenience functions", () => {
    it("should call the correct methods", async () => {
      const mockResponse = {data: "test"};
      mockApiClient.get.mockResolvedValue({data: mockResponse});
      mockApiClient.post.mockResolvedValue({data: mockResponse});
      mockApiClient.patch.mockResolvedValue({data: mockResponse});
      mockApiClient.put.mockResolvedValue({data: mockResponse});
      mockApiClient.delete.mockResolvedValue({});

      // Test all convenience functions
      await FolderAPI.getFolderChildren("folder-1", true);
      await FolderAPI.createFolder({name: "Test"});
      await FolderAPI.updateFolder("folder-1", {name: "Updated"});
      await FolderAPI.deleteFolder("folder-1");
      await FolderAPI.moveFolder("folder-1", {newParentId: "parent"});
      await FolderAPI.createQuery("folder-1", {name: "Query", sql: "SELECT 1"});
      await FolderAPI.createQueryInRoot({name: "Root Query", sql: "SELECT 1"});
      await FolderAPI.getQueries("folder-1");
      await FolderAPI.getQuery("query-1");
      await FolderAPI.updateQuery("folder-1", "query-1", {name: "Updated"});
      await FolderAPI.deleteQuery("query-1");
      await FolderAPI.moveQuery("query-1", {newFolderId: "folder-2"});

      expect(mockApiClient.get).toHaveBeenCalledTimes(3);
      expect(mockApiClient.post).toHaveBeenCalledTimes(3);
      expect(mockApiClient.patch).toHaveBeenCalledTimes(1);
      // moveFolder + updateQuery + moveQuery each use PUT
      expect(mockApiClient.put).toHaveBeenCalledTimes(3);
      expect(mockApiClient.delete).toHaveBeenCalledTimes(2);
    });
  });
});
