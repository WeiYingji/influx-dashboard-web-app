import React, {createContext, useContext, useState} from "react";
import type {FolderNodeDTO} from "~/lib/api/types";

interface FolderContextType {
  folderData: FolderNodeDTO[];
  setFolderData: (data: FolderNodeDTO[]) => void;
  selectedFolderId: string | undefined;
  setSelectedFolderId: (id: string | undefined) => void;
  queryReloadTrigger: number;
  triggerQueryReload: () => void;
}

const FolderContext = createContext<FolderContextType | undefined>(undefined);

interface FolderProviderProps {
  children: React.ReactNode;
}

export function FolderProvider({children}: FolderProviderProps) {
  const [folderData, setFolderData] = useState<FolderNodeDTO[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | undefined>();
  const [queryReloadTrigger, setQueryReloadTrigger] = useState<number>(0);

  const triggerQueryReload = () => {
    setQueryReloadTrigger((prev) => prev + 1);
  };

  return (
    <FolderContext.Provider
      value={{
        folderData,
        setFolderData,
        selectedFolderId,
        setSelectedFolderId,
        queryReloadTrigger,
        triggerQueryReload,
      }}
    >
      {children}
    </FolderContext.Provider>
  );
}

export function useFolderContext() {
  const context = useContext(FolderContext);
  if (context === undefined) {
    throw new Error("useFolderContext must be used within a FolderProvider");
  }
  return context;
}
