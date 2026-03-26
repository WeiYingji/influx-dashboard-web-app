import {apiClient} from "./client";
import type {
  CreateFolderRequest,
  CreateQueryRequest,
  FolderChildrenResponse,
  FolderDTO,
  FolderNodeDTO,
  MoveFolderRequest,
  MoveQueryRequest,
  QueryDTO,
  UpdateFolderRequest,
  UpdateQueryRequest,
} from "./types";

// Real API Implementation
class FolderApiService {
  private baseUrl = "/folders";

  /**
   * Get all folders (root level)
   */
  async getFolders(): Promise<FolderNodeDTO[]> {
    const {data} = await apiClient.get(`${this.baseUrl}/root/children`, {
      params: {includeQueries: true},
    });
    return data.data.children || [];
  }

  /**
   * Get folder children (lazy loading)
   */
  async getFolderChildren(
    folderId: string = "root",
    includeQueries: boolean = true,
  ): Promise<FolderChildrenResponse> {
    const {data} = await apiClient.get(`${this.baseUrl}/${folderId}/children`, {
      params: {includeQueries},
    });
    return data.data;
  }

  /**
   * Create a new folder
   */
  async createFolder(request: CreateFolderRequest): Promise<FolderDTO> {
    const {data} = await apiClient.post(this.baseUrl, request);
    return data.data;
  }

  /**
   * Update folder name or sort order
   */
  async updateFolder(folderId: string, request: UpdateFolderRequest): Promise<FolderDTO> {
    const {data} = await apiClient.patch(`${this.baseUrl}/${folderId}`, request);
    return data.data;
  }

  /**
   * Delete a folder (cascade)
   */
  async deleteFolder(folderId: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${folderId}`);
  }

  /**
   * Move folder to a new parent
   */
  async moveFolder(folderId: string, request: MoveFolderRequest): Promise<FolderDTO> {
    const {data} = await apiClient.put(`${this.baseUrl}/${folderId}/move`, request);
    return data.data;
  }

  /**
   * Create a query in a folder
   */
  async createQuery(folderId: string, request: CreateQueryRequest): Promise<QueryDTO> {
    const {data} = await apiClient.post(`${this.baseUrl}/${folderId}/queries`, request);
    return data.data;
  }

  /**
   * Create a query in virtual root
   */
  async createQueryInRoot(request: CreateQueryRequest): Promise<QueryDTO> {
    const {data} = await apiClient.post(`${this.baseUrl}/queries`, request);
    return data.data;
  }

  /**
   * Get queries in a folder
   */
  async getQueries(folderId: string): Promise<QueryDTO[]> {
    const {data} = await apiClient.get(`${this.baseUrl}/${folderId}/queries`);
    return data.data;
  }

  /**
   * Get a single query by ID
   */
  async getQuery(queryId: string): Promise<QueryDTO> {
    const {data} = await apiClient.get(`${this.baseUrl}/queries/${queryId}`);
    return data.data;
  }

  /**
   * Update a query
   */
  async updateQuery(
    folderId: string,
    queryId: string,
    request: UpdateQueryRequest,
  ): Promise<QueryDTO> {
    const {data} = await apiClient.put(`${this.baseUrl}/${folderId}/queries/${queryId}`, request);
    return data.data;
  }

  /**
   * Delete a query
   */
  async deleteQuery(queryId: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/queries/${queryId}`);
  }

  /**
   * Move a query to another folder
   */
  async moveQuery(queryId: string, request: MoveQueryRequest): Promise<QueryDTO> {
    const {data} = await apiClient.put(`${this.baseUrl}/queries/${queryId}/move`, request);
    return data.data;
  }
}

// Export singleton instance
export const folderApi = new FolderApiService();

// Path calculation utilities
export const FolderUtils = {
  /**
   * Find the path to a specific folder node
   */
  findPathToNode: (nodes: FolderNodeDTO[], targetId: string): FolderNodeDTO[] => {
    for (const node of nodes) {
      if (node.id === targetId) {
        return [node];
      }
      if (node.children) {
        const childPath = FolderUtils.findPathToNode(node.children, targetId);
        if (childPath.length > 0) {
          return [node, ...childPath];
        }
      }
    }
    return [];
  },

  /**
   * Get breadcrumb items from folder path
   */
  getBreadcrumbItems: (path: FolderNodeDTO[]) => {
    return path.map((node, index) => ({
      id: node.id,
      name: node.name,
      isLast: index === path.length - 1,
    }));
  },
};

// Export individual functions for convenience
export const FolderAPI = {
  getFolders: () => folderApi.getFolders(),
  getFolderChildren: (folderId?: string, includeQueries?: boolean) =>
    folderApi.getFolderChildren(folderId, includeQueries),
  createFolder: (request: CreateFolderRequest) => folderApi.createFolder(request),
  updateFolder: (folderId: string, request: UpdateFolderRequest) =>
    folderApi.updateFolder(folderId, request),
  deleteFolder: (folderId: string) => folderApi.deleteFolder(folderId),
  moveFolder: (folderId: string, request: MoveFolderRequest) =>
    folderApi.moveFolder(folderId, request),
  createQuery: (folderId: string, request: CreateQueryRequest) =>
    folderApi.createQuery(folderId, request),
  createQueryInRoot: (request: CreateQueryRequest) => folderApi.createQueryInRoot(request),
  getQueries: (folderId: string) => folderApi.getQueries(folderId),
  getQuery: (queryId: string) => folderApi.getQuery(queryId),
  updateQuery: (folderId: string, queryId: string, request: UpdateQueryRequest) =>
    folderApi.updateQuery(folderId, queryId, request),
  deleteQuery: (queryId: string) => folderApi.deleteQuery(queryId),
  moveQuery: (queryId: string, request: MoveQueryRequest) => folderApi.moveQuery(queryId, request),
};
