import {useDraggable} from "@dnd-kit/core";
import {LayoutGrid, Plus} from "lucide-react";
import React from "react";
import {useSearchParams} from "react-router";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import {Button} from "../ui/button";

// import {InfluxQueryBuilder} from "../InfluxQueryBuilder";
import {useFolderContext} from "~/contexts/FolderContext";
import {FolderUtils} from "~/lib/api/folder";
import QueryBuilder from "../QueryBuilder/QueryBuilder";
import type {QueryParameters} from "../QueryBuilder/types";
import {useQueryPanel} from "./useQueryPanel";

// Dashboard mode compact query card
const DashboardQueryCard: React.FC<{
  query: {
    id: string;
    title: string;
    params?: QueryParameters;
  };
}> = ({query}) => {
  // Extract graph URL from lastRun params
  const graphUrl = query.params?.lastRun?.panels?.graphUrl;
  const hasGraph = graphUrl && graphUrl.trim() !== "";

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow overflow-hidden">
      {/* Title */}
      <div className="px-4 py-3 border-b bg-slate-50">
        <h3 className="font-semibold text-slate-800 truncate">{query.title || "Untitled Query"}</h3>
      </div>

      {/* Graph Area */}
      <div className="p-4 bg-white">
        {hasGraph ? (
          <iframe
            src={graphUrl}
            width="100%"
            height="300"
            className="border-0 rounded"
            title={`Graph for ${query.title}`}
          />
        ) : (
          <div className="h-[300px] flex items-center justify-center bg-slate-50 rounded border border-dashed border-slate-300">
            <p className="text-slate-400 text-sm">No graph data available</p>
          </div>
        )}
      </div>
    </div>
  );
};

// Draggable wrapper for QueryBuilder
const DraggableQueryBuilder: React.FC<{
  query: {
    id: string;
    title: string;
    isNew?: boolean;
    isDirty: boolean;
    params?: QueryParameters;
  };
  onRemove: () => void;
  onTitleChange: (newTitle: string) => void;
  onSave: () => void;
  onParamsChange: (newParams: QueryParameters) => void;
  isLoading: boolean;
}> = ({query, onRemove, onTitleChange, onSave, onParamsChange, isLoading}) => {
  // Encode query data in the drag ID using a delimiter that won't appear in IDs
  // Format: "query:::{id}:::{title}"
  const {attributes, listeners, setNodeRef} = useDraggable({
    id: `query:::${query.id}:::${query.title}`,
  });

  return (
    <div ref={setNodeRef}>
      <QueryBuilder
        queryId={query.id}
        title={query.title}
        onRemove={onRemove}
        onTitleChange={onTitleChange}
        onSave={onSave}
        isNewQuery={query.isNew || false}
        isLoading={isLoading}
        params={query.params}
        onParamsChange={onParamsChange}
        hasUnsavedChanges={query.isDirty}
        dragHandleProps={{...attributes, ...listeners}}
      />
    </div>
  );
};

export function QueryPanelLayout() {
  const {folderData, selectedFolderId, queryReloadTrigger} = useFolderContext();
  const {
    queries,
    loading,
    error,
    addNewQuery,
    updateQueryTitle,
    updateQueryParams,
    removeQuery,
    saveQuery,
    clearError,
  } = useQueryPanel(selectedFolderId, queryReloadTrigger);

  const [searchParams, setSearchParams] = useSearchParams();

  // Read dashboard mode from URL parameter, default to false if missing
  const isDashboardMode = searchParams.get("dashboard") === "true";

  // Toggle dashboard mode by updating URL parameter
  const toggleDashboardMode = () => {
    const newSearchParams = new URLSearchParams(searchParams);
    if (isDashboardMode) {
      newSearchParams.delete("dashboard");
    } else {
      newSearchParams.set("dashboard", "true");
    }
    setSearchParams(newSearchParams);
  };

  const breadcrumbItems = React.useMemo(() => {
    if (!selectedFolderId || folderData.length === 0) {
      return [];
    }

    const path = FolderUtils.findPathToNode(folderData, selectedFolderId);
    return FolderUtils.getBreadcrumbItems(path);
  }, [folderData, selectedFolderId]);

  return (
    <div className="flex-1 bg-gray-50 p-1">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Breadcrumb>
            <BreadcrumbList>
              {breadcrumbItems.length > 0 ? (
                breadcrumbItems.map((item) => (
                  <React.Fragment key={item.id}>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      {item.isLast ? (
                        <BreadcrumbPage className="text-[#1d3150] font-semibold">
                          {item.name}
                        </BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink className="text-[#8c8c8c]">{item.name}</BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  </React.Fragment>
                ))
              ) : (
                <>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage className="text-[#1d3150] font-semibold">
                      Select a folder
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              )}
            </BreadcrumbList>
          </Breadcrumb>
        </div>

        {/* Right-aligned Actions */}
        <div className="flex items-center gap-3">
          <Button
            onClick={addNewQuery}
            className="bg-[#fff8da] hover:bg-[#fff5c7] text-black border border-gray-300 gap-2"
            disabled={loading.load || !selectedFolderId || isDashboardMode}
            title={
              isDashboardMode
                ? "Exit dashboard mode to create new queries"
                : !selectedFolderId
                  ? "Select a folder first to create a new query"
                  : loading.load
                    ? "Loading queries..."
                    : "Create a new query"
            }
          >
            <Plus className="h-4 w-4" />
            New Query
          </Button>
          <Button
            onClick={toggleDashboardMode}
            className={`${
              isDashboardMode
                ? "bg-blue-500 hover:bg-blue-600 text-white"
                : "bg-[#fff8da] hover:bg-[#fff5c7] text-black"
            } border border-gray-300 gap-2`}
          >
            <LayoutGrid className="h-4 w-4" />
            {isDashboardMode ? "Exit Dashboard" : "Dashboard Mode"}
          </Button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm mb-4">
          {error}
          <button onClick={clearError} className="ml-2 text-red-500 hover:text-red-700">
            ×
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading.load && (
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading queries...</span>
        </div>
      )}

      {/* Results Area - Multi Query Support */}
      {!loading.load && (
        <>
          {isDashboardMode ? (
            /* Dashboard Mode - Grid Layout (2 per row) */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {queries.map((query) => (
                <DashboardQueryCard key={query.id} query={query} />
              ))}
            </div>
          ) : (
            /* Normal Mode - Stacked Layout */
            <div className="space-y-4">
              {queries.map((query) => (
                <DraggableQueryBuilder
                  key={query.id}
                  query={query}
                  onRemove={() => removeQuery(query.id)}
                  onTitleChange={(newTitle) => updateQueryTitle(query.id, newTitle)}
                  onSave={() => saveQuery(query.id)}
                  onParamsChange={(newParams) => updateQueryParams(query.id, newParams)}
                  isLoading={loading[query.id] || false}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Empty State */}
      {!loading.load && queries.length === 0 && selectedFolderId && (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg">No queries in this folder</p>
          <p className="text-gray-400 text-sm mt-2">Click "New Query" to create your first query</p>
        </div>
      )}

      {/* No Folder Selected */}
      {!selectedFolderId && (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg">Select a folder to view and create queries</p>
          <p className="text-gray-400 text-sm mt-2">
            Choose a folder from the sidebar to get started
          </p>
        </div>
      )}
    </div>
  );
}
