import React from "react";
import {FolderAPI} from "~/lib/api/folder";
import type {CreateQueryRequest, UpdateQueryRequest} from "~/lib/api/types";
import {findUniqueName} from "~/lib/utils";
import type {QueryState} from "./queryPanelUtils";
import {
  cloneQueryParams,
  createTemporaryQueryState,
  hasUnsavedChanges,
  mapQueryDtoToState,
} from "./queryPanelUtils";

type FolderQueryApi = Pick<
  typeof FolderAPI,
  "getQueries" | "createQuery" | "updateQuery" | "deleteQuery"
>;

type UseQueryPanelOptions = {
  api?: FolderQueryApi;
  confirmDelete?: (message: string) => boolean;
};

const defaultOptions: Required<UseQueryPanelOptions> = {
  api: FolderAPI,
  confirmDelete: (message: string) =>
    typeof window !== "undefined" && typeof window.confirm === "function"
      ? window.confirm(message)
      : true,
};

const buildCreatePayload = (query: QueryState, name: string): CreateQueryRequest => ({
  name,
  sql: " ",
  description: null,
  params: query.params,
});

const buildUpdatePayload = (query: QueryState, name: string): UpdateQueryRequest => ({
  name,
  sql: " ",
  description: null,
  params: query.params,
});

export const useQueryPanel = (
  selectedFolderId?: string,
  reloadTrigger?: number,
  options?: UseQueryPanelOptions,
) => {
  const {api, confirmDelete} = {...defaultOptions, ...options};

  const [queries, setQueries] = React.useState<QueryState[]>([]);
  const [loading, setLoading] = React.useState<Record<string, boolean>>({});
  const [error, setError] = React.useState<string | null>(null);

  const loadQueries = React.useCallback(async () => {
    if (!selectedFolderId) {
      setQueries([]);
      return;
    }

    try {
      setLoading((prev) => ({...prev, load: true}));
      const folderQueries = await api.getQueries(selectedFolderId);
      setQueries(folderQueries.map((query) => mapQueryDtoToState(query)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queries");
    } finally {
      setLoading((prev) => ({...prev, load: false}));
    }
  }, [api, selectedFolderId]);

  React.useEffect(() => {
    void loadQueries();
  }, [loadQueries, reloadTrigger]);

  const addNewQuery = React.useCallback(() => {
    if (!selectedFolderId) {
      setError("Please select a folder first before creating a new query");
      return;
    }

    const existingNames = queries.map((q) => q.title);
    const uniqueName = findUniqueName("New Query", existingNames);
    const tempId = `temp_${Date.now()}`;
    const newQuery = createTemporaryQueryState(tempId, uniqueName);

    // Insert at the beginning so the new query appears at the top
    setQueries((prevQueries) => [newQuery, ...prevQueries]);
  }, [queries, selectedFolderId]);

  const updateQueryTitle = React.useCallback((queryId: string, newTitle: string) => {
    setQueries((prevQueries) =>
      prevQueries.map((query) => {
        if (query.id !== queryId) return query;
        const nextQuery = {
          ...query,
          title: newTitle,
        };
        return {
          ...nextQuery,
          isDirty: hasUnsavedChanges(nextQuery),
        };
      }),
    );
  }, []);

  const updateQueryParams = React.useCallback(
    (queryId: string, newParams: QueryState["params"]) => {
      setQueries((prevQueries) =>
        prevQueries.map((query) => {
          if (query.id !== queryId) return query;
          const clonedParams = cloneQueryParams(newParams);
          const nextQuery = {
            ...query,
            params: clonedParams,
          };
          return {
            ...nextQuery,
            isDirty: hasUnsavedChanges(nextQuery),
          };
        }),
      );
    },
    [],
  );

  const removeQuery = React.useCallback(
    async (queryId: string) => {
      const query = queries.find((item) => item.id === queryId);
      if (!query) return;

      if (query.isNew) {
        setQueries((prevQueries) => prevQueries.filter((item) => item.id !== queryId));
        return;
      }

      const confirmed = confirmDelete(
        `Are you sure you want to delete the query "${query.title}"? This action cannot be undone.`,
      );

      if (!confirmed) {
        return;
      }

      try {
        setLoading((prev) => ({...prev, [queryId]: true}));
        await api.deleteQuery(queryId);
        setQueries((prevQueries) => prevQueries.filter((item) => item.id !== queryId));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete query");
      } finally {
        setLoading((prev) => ({...prev, [queryId]: false}));
      }
    },
    [api, confirmDelete, queries],
  );

  const saveQuery = React.useCallback(
    async (queryId: string) => {
      const query = queries.find((item) => item.id === queryId);
      if (!query) return;

      if (!selectedFolderId) {
        setError("Please select a folder before saving the query");
        return;
      }

      if (!query.title.trim()) {
        setError("Query name cannot be empty");
        return;
      }

      try {
        setLoading((prev) => ({...prev, [queryId]: true}));
        setError(null);

        const existingNames = queries
          .filter((item) => item.id !== queryId)
          .map((item) => item.title);
        const uniqueName = findUniqueName(query.title.trim(), existingNames);

        if (query.isNew) {
          const response = await api.createQuery(
            selectedFolderId,
            buildCreatePayload(query, uniqueName),
          );
          const nextQuery = mapQueryDtoToState(response, "createdAt");

          setQueries((prevQueries) =>
            prevQueries.map((item) => (item.id === queryId ? nextQuery : item)),
          );
        } else {
          const response = await api.updateQuery(
            selectedFolderId,
            queryId,
            buildUpdatePayload(query, uniqueName),
          );
          const nextQuery = mapQueryDtoToState(response, "updatedAt");

          setQueries((prevQueries) =>
            prevQueries.map((item) =>
              item.id === queryId
                ? {
                    ...item,
                    ...nextQuery,
                  }
                : item,
            ),
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save query");
      } finally {
        setLoading((prev) => ({...prev, [queryId]: false}));
      }
    },
    [api, queries, selectedFolderId],
  );

  const clearError = React.useCallback(() => setError(null), []);

  return {
    queries,
    loading,
    error,
    addNewQuery,
    updateQueryTitle,
    updateQueryParams,
    removeQuery,
    saveQuery,
    clearError,
  };
};

export type UseQueryPanelReturn = ReturnType<typeof useQueryPanel>;
