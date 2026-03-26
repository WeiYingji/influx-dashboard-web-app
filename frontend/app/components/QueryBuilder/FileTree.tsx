import {useDraggable, useDroppable} from "@dnd-kit/core";
import {AlertTriangle, ChevronRight, Plus, X} from "lucide-react";
import React from "react";
import {FolderAPI} from "~/lib/api/folder";
import type {FolderNodeDTO} from "~/lib/api/types";
import {findUniqueName} from "~/lib/utils";
import {Button} from "../ui/button";
import {Card, CardContent} from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {Input} from "../ui/input";

type FileTreeProps = {
  data: FolderNodeDTO[];
  onDataChange?: (data: FolderNodeDTO[]) => void;
  selectedFolderId?: string;
  onFolderSelect?: (folderId?: string) => void;
};

const FileTree: React.FC<FileTreeProps> = ({
  data,
  onDataChange,
  selectedFolderId,
  onFolderSelect,
}) => {
  const [openNodes, setOpenNodes] = React.useState<Record<string, boolean>>({});
  const [editingNode, setEditingNode] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState<string>("");
  const [localData, setLocalData] = React.useState<FolderNodeDTO[]>(data);
  const [loading, setLoading] = React.useState<Record<string, boolean>>({});
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [deletingFolderId, setDeletingFolderId] = React.useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState<boolean>(false);
  const [folderToDelete, setFolderToDelete] = React.useState<{
    id: string;
    name: string;
    hasChildren: boolean;
  } | null>(null);
  // Note: Drag handlers moved to MainLayout for unified DndContext

  React.useEffect(() => {
    setLocalData(data);
  }, [data]);

  // Helper function to find node by ID (placed before usages to satisfy linter)
  const findNodeById = React.useCallback(
    (node: FolderNodeDTO, id: string): FolderNodeDTO | null => {
      if (node.id === id) return node;
      if (node.children) {
        for (const child of node.children) {
          const found = findNodeById(child, id);
          if (found) return found;
        }
      }
      return null;
    },
    [],
  );

  // Select text when editing starts for new folders
  React.useEffect(() => {
    if (editingNode && editingNode.startsWith("folder_") && inputRef.current) {
      inputRef.current.select();
    }
  }, [editingNode]);

  const generateId = () => `folder_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const getSiblingNames = React.useCallback(
    (parentId: string | null): string[] => {
      if (parentId && parentId !== "root") {
        const parent = findNodeById(
          localData.find((node) => findNodeById(node, parentId)) || localData[0],
          parentId,
        );
        return parent?.children?.map((child) => child.name.trim()) || [];
      }

      return localData.map((node) => node.name.trim());
    },
    [localData, findNodeById],
  );

  const fetchSiblingNames = React.useCallback(
    async (parentId: string | null): Promise<string[]> => {
      const localNames = getSiblingNames(parentId);

      try {
        if (!parentId || parentId === "root") {
          const folders = await FolderAPI.getFolders();
          return folders.map((folder) => folder.name.trim());
        }

        const response = await FolderAPI.getFolderChildren(parentId, true);
        return (response.children || []).map((child) => child.name.trim());
      } catch {
        // If fetching fails, fall back to local names to avoid blocking folder creation
        return localNames.map((name) => name.trim());
      }
    },
    [getSiblingNames],
  );

  const toggleNode = async (nodeId: string) => {
    const isCurrentlyOpen = openNodes[nodeId];

    // If we're opening the node and it doesn't have children loaded yet, load them
    if (!isCurrentlyOpen) {
      const node = findNodeById(
        localData.find((n) => findNodeById(n, nodeId)) || localData[0],
        nodeId,
      );
      if (node && (!node.children || node.children.length === 0)) {
        try {
          setLoading((prev) => ({...prev, [nodeId]: true}));
          const response = await FolderAPI.getFolderChildren(nodeId, true);

          // Update the node with its children
          const updateNodeWithChildren = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
            return nodes.map((n) => {
              if (n.id === nodeId) {
                return {
                  ...n,
                  children: response.children || [],
                  queries: response.queries || [],
                };
              }
              if (n.children) {
                return {
                  ...n,
                  children: updateNodeWithChildren(n.children),
                };
              }
              return n;
            });
          };

          const updatedData = updateNodeWithChildren(localData);
          setLocalData(updatedData);
          onDataChange?.(updatedData);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to load folder children");
        } finally {
          setLoading((prev) => ({...prev, [nodeId]: false}));
        }
      }
    }

    setOpenNodes((prev) => ({
      ...prev,
      [nodeId]: !prev[nodeId],
    }));
  };

  // Note: DND helpers and handlers are now handled by MainLayout's DndContext

  const addNewFolder = async (parentId?: string) => {
    const tempId = generateId();
    const normalizedParentId = parentId ?? null;
    const siblingNames = await fetchSiblingNames(normalizedParentId);
    const uniqueName = findUniqueName("New Folder", siblingNames);

    // Determine sort order so the new folder appears at the top (min - 1)
    const getMinSiblingSortOrder = (pId: string | null): number => {
      if (pId && pId !== "root") {
        const parent = findNodeById(
          localData.find((node) => findNodeById(node, pId)) || localData[0],
          pId,
        );
        const sortOrders = parent?.children?.map((c) => c.sortOrder) || [];
        return sortOrders.length > 0 ? Math.min(...sortOrders) : 0;
      }
      const sortOrders = localData.map((n) => n.sortOrder);
      return sortOrders.length > 0 ? Math.min(...sortOrders) : 0;
    };
    const newSortOrder = getMinSiblingSortOrder(normalizedParentId) - 1;

    const tempFolder: FolderNodeDTO = {
      id: tempId,
      name: uniqueName,
      isRoot: false,
      parentId: parentId || null,
      sortOrder: newSortOrder,
      ownerId: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      children: [],
      queries: [],
    };

    // Optimistic update
    if (parentId) {
      const updateData = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
        return nodes.map((node) => {
          if (node.id === parentId) {
            return {
              ...node,
              // Insert at the beginning for immediate visual top placement
              children: [tempFolder, ...(node.children || [])],
            };
          }
          if (node.children) {
            return {
              ...node,
              children: updateData(node.children),
            };
          }
          return node;
        });
      };
      const updatedData = updateData(localData);
      setLocalData(updatedData);
      onDataChange?.(updatedData);
      setOpenNodes((prev) => ({...prev, [parentId]: true}));
    } else {
      // Insert at the beginning for immediate visual top placement
      const updatedData = [tempFolder, ...localData];
      setLocalData(updatedData);
      onDataChange?.(updatedData);
    }

    // Start editing the new folder immediately
    setEditingNode(tempId);
    setEditingName(uniqueName);
    setOpenNodes((prev) => ({...prev, [tempId]: true}));
  };

  const startEdit = (nodeId: string, currentName: string) => {
    setEditingNode(nodeId);
    setEditingName(currentName);
  };

  const removeFolderFromTree = React.useCallback(
    (nodes: FolderNodeDTO[], targetId: string): FolderNodeDTO[] => {
      return nodes
        .filter((node) => node.id !== targetId)
        .map((node) => ({
          ...node,
          children: node.children ? removeFolderFromTree(node.children, targetId) : [],
        }));
    },
    [],
  );

  const handleDeleteClick = React.useCallback(
    (nodeId: string) => {
      const node = localData.find((root) => findNodeById(root, nodeId));
      if (!node) return;

      // Compute hasChildren once during click, not on every render
      const hasChildren = Boolean(node.children?.length);

      setFolderToDelete({
        id: nodeId,
        name: node.name,
        hasChildren,
      });
      setDeleteDialogOpen(true);
    },
    [findNodeById, localData],
  );

  const confirmDelete = React.useCallback(async () => {
    if (!folderToDelete) return;

    const folderId = folderToDelete.id;

    try {
      setDeletingFolderId(folderId);
      await FolderAPI.deleteFolder(folderId);

      const updatedData = removeFolderFromTree(localData, folderId);

      // Batch state updates for better performance
      React.startTransition(() => {
        setLocalData(updatedData);
        onDataChange?.(updatedData);

        // Clear selection if the deleted folder was selected
        if (selectedFolderId === folderId) {
          onFolderSelect?.(undefined);
        }

        setError(null);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete folder");
    } finally {
      // Batch cleanup state updates
      setDeletingFolderId(null);
      setDeleteDialogOpen(false);
      setFolderToDelete(null);
    }
  }, [
    folderToDelete,
    localData,
    onDataChange,
    onFolderSelect,
    removeFolderFromTree,
    selectedFolderId,
  ]);

  const cancelDelete = React.useCallback(() => {
    setDeleteDialogOpen(false);
    setFolderToDelete(null);
  }, []);

  // Memoized dialog component to prevent unnecessary re-renders
  const DeleteDialog = React.memo(() => (
    <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-destructive" />
            </div>
            <div>
              <DialogTitle className="text-left">Delete Folder</DialogTitle>
              <DialogDescription className="text-left">
                This action cannot be undone.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-4">
          <p className="text-sm text-foreground">
            Are you sure you want to delete the folder{" "}
            <span className="font-semibold text-foreground">"{folderToDelete?.name}"</span>?
            {folderToDelete?.hasChildren && (
              <span className="block mt-2 text-destructive text-xs">
                This folder contains subfolders that will also be deleted.
              </span>
            )}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={cancelDelete}
            disabled={deletingFolderId === folderToDelete?.id}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={confirmDelete}
            disabled={deletingFolderId === folderToDelete?.id}
          >
            {deletingFolderId === folderToDelete?.id ? (
              <>
                <div className="w-4 h-4 animate-spin rounded-full border-2 border-destructive-foreground/20 border-t-destructive-foreground mr-2" />
                Deleting...
              </>
            ) : (
              "Delete Folder"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ));

  const saveEdit = async () => {
    if (!editingNode || !editingName.trim()) {
      // If it's a new folder with empty name, remove it
      if (editingNode && !editingName.trim()) {
        const removeTempFolder = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
          return nodes
            .filter((node) => node.id !== editingNode)
            .map((node) => ({
              ...node,
              children: node.children ? removeTempFolder(node.children) : [],
            }));
        };
        const cleanedData = removeTempFolder(localData);
        setLocalData(cleanedData);
        onDataChange?.(cleanedData);
        setEditingNode(null);
        setEditingName("");
      }
      return;
    }

    const currentNode = findNodeById(
      localData.find((node) => findNodeById(node, editingNode)) || localData[0],
      editingNode,
    );
    const originalName = currentNode?.name;

    // Check if this is a new folder (temp ID starts with "folder_")
    const isNewFolder = editingNode.startsWith("folder_");

    if (originalName === editingName.trim() && !isNewFolder) {
      // No change, just cancel edit
      setEditingNode(null);
      setEditingName("");
      return;
    }

    try {
      setLoading((prev) => ({...prev, [editingNode]: true}));

      if (isNewFolder) {
        // Create new folder
        // For new folders, we need to find the parent ID from the tree structure
        const findParentId = (nodes: FolderNodeDTO[], targetId: string): string | undefined => {
          for (const node of nodes) {
            if (node.children?.some((child) => child.id === targetId)) {
              return node.id;
            }
            if (node.children) {
              const found = findParentId(node.children, targetId);
              if (found) return found;
            }
          }
          return undefined;
        };
        const parentId = findParentId(localData, editingNode);

        // Check for duplicate names at the same level
        const remoteSiblingNames = await fetchSiblingNames(parentId || null);
        const filteredSiblingNames = remoteSiblingNames.filter((name) => {
          if (!originalName) return true;
          return name.trim().toLowerCase() !== originalName.trim().toLowerCase();
        });
        const uniqueName = findUniqueName(editingName.trim(), filteredSiblingNames);

        // Compute sortOrder so the new folder will be at the top (min - 1)
        const computeMinSiblingSortOrder = (pId: string | null): number => {
          if (pId && pId !== "root") {
            const parent = findNodeById(
              localData.find((node) => findNodeById(node, pId)) || localData[0],
              pId,
            );
            const sortOrders = parent?.children?.map((c) => c.sortOrder) || [];
            return sortOrders.length > 0 ? Math.min(...sortOrders) : 0;
          }
          const sortOrders = localData.map((n) => n.sortOrder);
          return sortOrders.length > 0 ? Math.min(...sortOrders) : 0;
        };
        const createSortOrder = computeMinSiblingSortOrder(parentId || null) - 1;

        const response = await FolderAPI.createFolder({
          name: uniqueName,
          parentId,
          sortOrder: createSortOrder,
        });

        // Convert FolderDTO to FolderNodeDTO
        const folderNode: FolderNodeDTO = {
          ...response,
          children: [],
          queries: [],
        };

        // Replace temp folder with real folder from API
        const replaceTempFolder = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
          return nodes.map((node) => {
            if (node.id === editingNode) {
              return folderNode;
            }
            if (node.children) {
              return {
                ...node,
                children: replaceTempFolder(node.children),
              };
            }
            return node;
          });
        };
        const finalData = replaceTempFolder(localData);
        setLocalData(finalData);
        onDataChange?.(finalData);
        setEditingNode(null);
        setEditingName("");
      } else {
        // Update existing folder - check for duplicates
        const currentNode = findNodeById(
          localData.find((node) => findNodeById(node, editingNode)) || localData[0],
          editingNode,
        );
        const remoteSiblingNames = await fetchSiblingNames(currentNode?.parentId || null);
        // Remove current name from sibling names to allow keeping the same name
        const otherSiblingNames = remoteSiblingNames.filter((name) => {
          if (!originalName) return true;
          return name.trim().toLowerCase() !== originalName.trim().toLowerCase();
        });
        const uniqueName = findUniqueName(editingName.trim(), otherSiblingNames);

        const response = await FolderAPI.updateFolder(editingNode, {
          name: uniqueName,
        });

        const updateData = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
          return nodes.map((node) => {
            if (node.id === editingNode) {
              return {...node, name: uniqueName, updatedAt: response.updatedAt};
            }
            if (node.children) {
              return {
                ...node,
                children: updateData(node.children),
              };
            }
            return node;
          });
        };

        const updatedData = updateData(localData);
        setLocalData(updatedData);
        onDataChange?.(updatedData);
        setEditingNode(null);
        setEditingName("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save folder");
      // If it's a new folder and save failed, remove it
      if (isNewFolder) {
        const removeTempFolder = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
          return nodes
            .filter((node) => node.id !== editingNode)
            .map((node) => ({
              ...node,
              children: node.children ? removeTempFolder(node.children) : [],
            }));
        };
        const cleanedData = removeTempFolder(localData);
        setLocalData(cleanedData);
        onDataChange?.(cleanedData);
        setEditingNode(null);
        setEditingName("");
      }
    } finally {
      setLoading((prev) => ({...prev, [editingNode]: false}));
    }
  };

  const cancelEdit = () => {
    // If it's a new folder (temp ID), remove it when canceling
    if (editingNode && editingNode.startsWith("folder_")) {
      const removeTempFolder = (nodes: FolderNodeDTO[]): FolderNodeDTO[] => {
        return nodes
          .filter((node) => node.id !== editingNode)
          .map((node) => ({
            ...node,
            children: node.children ? removeTempFolder(node.children) : [],
          }));
      };
      const cleanedData = removeTempFolder(localData);
      setLocalData(cleanedData);
      onDataChange?.(cleanedData);
    }
    setEditingNode(null);
    setEditingName("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      saveEdit();
    } else if (e.key === "Escape") {
      cancelEdit();
    }
  };
  // DnD-enabled row component
  const NodeRow: React.FC<{node: FolderNodeDTO}> = ({node}) => {
    const isOpen = openNodes[node.id] || false;
    const isEditing = editingNode === node.id;
    const isLoading = loading[node.id] || false;

    // Draggable/Droppable hooks
    const {attributes, listeners, setNodeRef: setDragRef} = useDraggable({id: node.id});
    const {setNodeRef: setDropRef, isOver} = useDroppable({id: node.id});

    const setCombinedRef = (el: HTMLElement | null) => {
      setDropRef(el);
      setDragRef(el);
    };

    return (
      <div key={node.id}>
        <div
          ref={setCombinedRef}
          {...attributes}
          {...listeners}
          className={`group relative w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-150 cursor-pointer ${
            selectedFolderId === node.id
              ? "bg-[#fff5c7] text-black shadow-md border border-[#ffcf00]/20 ring-1 ring-[#ffcf00]/10 font-medium"
              : `hover:bg-muted/30 ${isOver ? "bg-accent/50 ring-1 ring-ring/20" : ""}`
          }`}
          onClick={async () => {
            await toggleNode(node.id);
            onFolderSelect?.(node.id);
          }}
        >
          <div className="flex items-center justify-center w-5 h-5 flex-shrink-0">
            {isLoading ? (
              <div
                className="w-4 h-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground"
                aria-label="Loading"
              />
            ) : (
              <div
                className={`transition-transform duration-200 ${isOpen ? "rotate-90" : "rotate-0"}`}
              >
                <ChevronRight
                  className={`w-4 h-4 transition-colors ${
                    selectedFolderId === node.id
                      ? "text-black"
                      : "text-muted-foreground group-hover:text-foreground"
                  }`}
                />
              </div>
            )}
          </div>

          <div className="flex-1 text-left min-w-0 pr-2">
            {isEditing ? (
              <div className="flex items-center gap-2">
                <Input
                  ref={inputRef}
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onBlur={saveEdit}
                  placeholder={
                    editingNode?.startsWith("folder_") ? "Enter folder name" : "Enter name"
                  }
                  className="h-8 text-sm font-medium bg-background border-input focus:border-ring focus:ring-1 focus:ring-ring/20 rounded-md px-2 w-full placeholder-muted-foreground"
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  disabled={isLoading}
                />
              </div>
            ) : (
              <span
                className={`inline-block align-middle text-sm leading-5 truncate transition-colors ${
                  selectedFolderId === node.id
                    ? "text-black font-semibold"
                    : "font-medium text-foreground group-hover:text-foreground"
                }`}
                title={node.name}
                onClick={(e) => {
                  e.stopPropagation();
                  startEdit(node.id, node.name);
                }}
                style={{cursor: "text"}}
                tabIndex={0}
                role="button"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    startEdit(node.id, node.name);
                  }
                }}
              >
                {node.name}
              </span>
            )}
          </div>

          <div
            className={`flex items-center gap-1 flex-shrink-0 transition-opacity duration-150 ${
              selectedFolderId === node.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <Button
              variant="ghost"
              size="icon"
              className={`w-6 h-6 transition-colors ${
                selectedFolderId === node.id
                  ? "text-black/80 hover:text-black hover:bg-black/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
              onClick={(e) => {
                e.stopPropagation();
                addNewFolder(node.id);
              }}
              aria-label="Add subfolder"
              title="Add subfolder"
              disabled={isLoading}
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={`w-6 h-6 transition-colors ${
                node.isRoot
                  ? "opacity-30 cursor-not-allowed"
                  : selectedFolderId === node.id
                    ? "text-black/80 hover:text-destructive hover:bg-destructive/10"
                    : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              }`}
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteClick(node.id);
              }}
              disabled={isLoading || deletingFolderId === node.id || node.isRoot}
              title={node.isRoot ? "Root folder cannot be deleted" : "Delete folder"}
            >
              {deletingFolderId === node.id ? (
                <div
                  className="w-3.5 h-3.5 animate-spin rounded-full border-2 border-destructive/20 border-t-destructive"
                  aria-label="Deleting"
                />
              ) : (
                <X className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </div>
        {isOpen && (
          <div className="ml-6 mt-1">
            {node.children && node.children.length > 0 ? (
              <div className="space-y-1">{renderTree(node.children)}</div>
            ) : (
              <div className="text-muted-foreground text-xs py-2 pl-3 italic">
                {isLoading ? "Loading..." : "No subfolders"}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderTree = (nodes: FolderNodeDTO[]) => {
    return nodes.map((node) => {
      return <NodeRow key={node.id} node={node} />;
    });
  };

  // Root-level droppable wrapper
  const RootDrop: React.FC<{children: React.ReactNode}> = ({children}) => {
    const {setNodeRef, isOver} = useDroppable({id: "root"});
    return (
      <div
        ref={setNodeRef}
        className={`transition-all duration-200 ${
          isOver ? "ring-1 ring-ring/20 rounded-lg bg-accent/30" : ""
        }`}
      >
        {children}
      </div>
    );
  };

  return (
    <Card className="h-full flex flex-col min-h-0 bg-card border-border/50 shadow-sm">
      <CardContent className="p-0 h-full flex flex-col min-h-0">
        <div className="flex flex-col h-full">
          {/* Header Section */}
          <div className="flex-shrink-0 border-b border-border/50 bg-muted/30">
            <div className="flex items-center justify-between p-2">
              {/* <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary"></div>
                <h3 className="text-sm font-medium text-foreground">Folders</h3>
              </div> */}
              <Button
                variant="outline"
                onClick={() => addNewFolder()}
                disabled={Object.values(loading).some(Boolean)}
              >
                <Plus className="mr-2" />
                <span>New</span>
              </Button>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mx-4 mt-4 bg-destructive/5 border border-destructive/20 text-destructive px-3 py-2 rounded-md text-xs flex items-center justify-between">
              <span className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-destructive"></div>
                {error}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setError(null)}
                className="h-5 w-5 p-0 text-destructive hover:text-destructive/80 hover:bg-destructive/10"
              >
                ×
              </Button>
            </div>
          )}

          {/* File Tree */}
          <RootDrop>
            <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 p-2">
              {localData.length > 0 ? (
                <div className="space-y-1">{renderTree(localData)}</div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-500 text-sm">No folders yet</p>
                  <p className="text-gray-400 text-xs mt-1">
                    Click "New" to create your first folder
                  </p>
                </div>
              )}
            </div>
          </RootDrop>
        </div>
      </CardContent>

      {/* Delete Confirmation Dialog */}
      <DeleteDialog />
    </Card>
  );
};

export default FileTree;
