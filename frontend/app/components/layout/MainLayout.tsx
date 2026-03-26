import {DndContext, DragOverlay, PointerSensor, useSensor, useSensors} from "@dnd-kit/core";
import React, {useCallback, useEffect, useState} from "react";
import {useLocation} from "react-router";
import {FolderProvider, useFolderContext} from "~/contexts/FolderContext";
import {useAuth} from "~/hooks/useAuth";
import {FolderAPI} from "~/lib/api/folder";
import type {FolderNodeDTO} from "~/lib/api/types";
import FileTree from "../QueryBuilder/FileTree";
import {Navbar} from "./Navbar";
import {Sidebar} from "./Sidebar";

interface MainLayoutProps {
  children: React.ReactNode;
}

function MainLayoutContent({children}: MainLayoutProps) {
  const {isAuthenticated, isLoading, setShowLoginModal} = useAuth();
  const {folderData, setFolderData, selectedFolderId, setSelectedFolderId, triggerQueryReload} =
    useFolderContext();
  const [folderLoading, setFolderLoading] = useState(true);
  const location = useLocation();
  const showFileTree = location.pathname.startsWith("/projects");
  const [fileTreeOpen, setFileTreeOpen] = useState<boolean>(true);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [toast, setToast] = useState<{type: "success" | "error"; message: string} | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  const handleDragEnd = useCallback(
    async (event: {active: {id: string | number}; over: {id: string | number} | null}) => {
      setActiveDragId(null);

      const {active, over} = event;
      if (!active?.id || !over?.id) return;

      const sourceId = String(active.id);
      const targetId = String(over.id);

      // Check if this is a query being dragged (queries have "query:::" prefix)
      if (sourceId.startsWith("query:::")) {
        // Extract query ID from the composite ID: "query:::{id}:::{title}"
        const parts = sourceId.split(":::");
        const queryId = parts[1];
        const targetFolderId = targetId === "root" ? "root" : targetId;

        try {
          await FolderAPI.moveQuery(queryId, {newFolderId: targetFolderId});

          // Show success message
          setToast({type: "success", message: "Query moved successfully"});
          setTimeout(() => setToast(null), 3000);

          // Trigger query reload to remove the moved query from current view
          // No need to refresh folder tree - the folder structure hasn't changed
          triggerQueryReload();

          // Stay in the current folder - don't navigate away
          // This allows user to continue moving other queries
        } catch (error) {
          // Show error message and keep query in current folder
          setToast({
            type: "error",
            message: error instanceof Error ? error.message : "Failed to move query",
          });
          setTimeout(() => setToast(null), 5000);
        }
        return;
      }

      // Handle folder moves
      if (sourceId === targetId) return;

      try {
        await FolderAPI.moveFolder(sourceId, {newParentId: targetId});

        // Show success message
        setToast({type: "success", message: "Folder moved successfully"});
        setTimeout(() => setToast(null), 3000);

        // Update the folder tree locally to preserve expanded state and children
        const newParentId = targetId === "root" ? null : targetId;

        // Helper to find and extract a folder from the tree
        const findAndRemoveFolder = (
          nodes: FolderNodeDTO[],
          folderId: string,
        ): {folder: FolderNodeDTO | null; updatedNodes: FolderNodeDTO[]} => {
          let foundFolder: FolderNodeDTO | null = null;

          const updatedNodes = nodes
            .filter((node) => {
              if (node.id === folderId) {
                foundFolder = node;
                return false;
              }
              return true;
            })
            .map((node) => {
              if (node.children) {
                const result = findAndRemoveFolder(node.children, folderId);
                if (result.folder) {
                  foundFolder = result.folder;
                }
                return {...node, children: result.updatedNodes};
              }
              return node;
            });

          return {folder: foundFolder, updatedNodes};
        };

        // Helper to insert a folder into the tree
        const insertFolder = (
          nodes: FolderNodeDTO[],
          folder: FolderNodeDTO,
          parentId: string | null,
        ): FolderNodeDTO[] => {
          if (parentId === null) {
            // Insert at root level
            return [...nodes, folder];
          }

          return nodes.map((node) => {
            if (node.id === parentId) {
              return {
                ...node,
                children: [...(node.children || []), folder],
              };
            }
            if (node.children) {
              return {
                ...node,
                children: insertFolder(node.children, folder, parentId),
              };
            }
            return node;
          });
        };

        // Remove folder from its old location
        const {folder: movedFolder, updatedNodes: nodesAfterRemoval} = findAndRemoveFolder(
          folderData,
          sourceId,
        );

        if (movedFolder) {
          // Update the folder's parentId
          const updatedFolder = {...movedFolder, parentId: newParentId};

          // Insert folder into new location
          const finalNodes = insertFolder(nodesAfterRemoval, updatedFolder, newParentId);

          setFolderData(finalNodes);

          // Navigate to the target folder
          if (targetId !== "root") {
            setSelectedFolderId(targetId);
          } else {
            setSelectedFolderId(undefined);
          }
        }
      } catch (error: unknown) {
        // Show error message with special handling for duplicate entry
        let errorMessage = "Failed to move folder";

        // Check if this is a 400 error with response data
        // FIXME: wait the backend api to add error type for this error
        if (
          error &&
          typeof error === "object" &&
          "response" in error &&
          error.response &&
          typeof error.response === "object" &&
          "status" in error.response &&
          "data" in error.response &&
          error.response.status === 400 &&
          error.response.data
        ) {
          const responseMessage = (error.response.data as {message?: string})?.message;

          // Check if the error message starts with "Duplicate entry"
          if (
            typeof responseMessage === "string" &&
            responseMessage.startsWith("Duplicate entry")
          ) {
            errorMessage = "Folder with same name already exists in target location";
          } else if (responseMessage) {
            errorMessage = responseMessage;
          }
        } else if (error instanceof Error) {
          errorMessage = error.message;
        }

        setToast({
          type: "error",
          message: errorMessage,
        });
        setTimeout(() => setToast(null), 5000);
      }
    },
    [folderData, setFolderData, setSelectedFolderId, triggerQueryReload],
  );

  useEffect(() => {
    // Only show login modal if we're not loading and not authenticated
    if (!isLoading && !isAuthenticated) {
      setShowLoginModal(true);
    }
  }, [isAuthenticated, isLoading, setShowLoginModal]);

  useEffect(() => {
    // Load folder data when component mounts
    const loadFolders = async () => {
      try {
        setFolderLoading(true);
        const folders = await FolderAPI.getFolders();
        setFolderData(folders);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("Failed to load folders:", error);
      } finally {
        setFolderLoading(false);
      }
    };

    if (isAuthenticated) {
      loadFolders();
    }
  }, [isAuthenticated, setFolderData]);

  const handleFolderDataChange = (newData: FolderNodeDTO[]) => {
    setFolderData(newData);
    // In a real app, you might want to sync this with a global state manager
    // or send updates to the server
  };

  const handleFolderSelect = async (folderId?: string) => {
    setSelectedFolderId(folderId);

    // Also ensure the folder's children are loaded if they haven't been loaded yet
    // This is handled by the FileTree component's toggleNode function
  };

  // Show loading spinner while checking authentication
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveDragId(String((e as {active: {id: string | number}}).active.id))}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col h-screen bg-gray-50">
        {/* Full-width navbar */}
        <Navbar />

        {/* Content area with sidebar and main content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <Sidebar />

          {/* FileTree Component with open/close toggle */}
          {showFileTree && (
            <div
              className={`${fileTreeOpen ? "w-1/4" : "w-8"} bg-gray-100 relative transition-all duration-200 ease-in-out border-r border-gray-200`}
            >
              {/* Toggle button at top-right of the filetree sidebar */}
              <button
                className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-md hover:bg-gray-200 text-gray-700 border border-gray-300 bg-white shadow-sm"
                onClick={() => setFileTreeOpen((v) => !v)}
                aria-label={fileTreeOpen ? "Close file tree" : "Open file tree"}
                title={fileTreeOpen ? "Close" : "Open"}
              >
                <span
                  className={`inline-block transform transition-transform ${
                    fileTreeOpen ? "rotate-180" : "rotate-0"
                  }`}
                >
                  ❯
                </span>
              </button>

              {fileTreeOpen ? (
                folderLoading ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
                      <p className="mt-2 text-sm text-gray-600">Loading folders...</p>
                    </div>
                  </div>
                ) : (
                  <FileTree
                    data={folderData}
                    onDataChange={handleFolderDataChange}
                    selectedFolderId={selectedFolderId}
                    onFolderSelect={handleFolderSelect}
                  />
                )
              ) : (
                <div className="h-full flex items-center justify-center text-[10px] text-gray-500 rotate-[-90deg] whitespace-nowrap select-none">
                  Query Folder
                </div>
              )}
            </div>
          )}

          {/* Main content */}
          <main className="flex-1 overflow-auto p-4">
            <div className="max-full mx-auto">{isAuthenticated ? children : <></>}</div>
          </main>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-2 duration-300">
          <div
            className={`px-6 py-3 rounded-lg shadow-lg border ${
              toast.type === "success"
                ? "bg-green-50 border-green-200 text-green-800"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === "success" ? (
                <span className="text-lg">✓</span>
              ) : (
                <span className="text-lg">✕</span>
              )}
              <span className="font-medium">{toast.message}</span>
            </div>
          </div>
        </div>
      )}

      {/* Drag overlay for visual feedback */}
      <DragOverlay>
        {activeDragId ? (
          <div className="pointer-events-none select-none inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/90 border shadow-md">
            {activeDragId.startsWith("query:::") ? (
              <span className="text-sm font-medium text-gray-800 max-w-[240px] truncate">
                {(() => {
                  // Extract query title from: "query:::{id}:::{title}"
                  const parts = activeDragId.split(":::");
                  const queryTitle = parts[2];
                  return queryTitle || "Query";
                })()}
              </span>
            ) : (
              <span className="text-sm font-medium text-gray-800 max-w-[240px] truncate">
                {(() => {
                  // Find folder name recursively
                  const findFolderName = (
                    folders: FolderNodeDTO[],
                    folderId: string,
                  ): string | null => {
                    for (const folder of folders) {
                      if (folder.id === folderId) return folder.name;
                      if (folder.children) {
                        const found = findFolderName(folder.children, folderId);
                        if (found !== null) return found;
                      }
                    }
                    return null;
                  };
                  return findFolderName(folderData, activeDragId) || "Folder";
                })()}
              </span>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

export function MainLayout({children}: MainLayoutProps) {
  return (
    <FolderProvider>
      <MainLayoutContent>{children}</MainLayoutContent>
    </FolderProvider>
  );
}
