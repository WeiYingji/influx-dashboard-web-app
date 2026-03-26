import {useEffect, useMemo, useRef} from "react";
import PanelTypeSelector from "./PanelTypeSelector";
import type {PanelType} from "./types";

interface GrafanaPanelProps {
  panelData: unknown;
  panelLoading: boolean;
  panelError: string | null;
  viewType: "table" | "graph";
  panelType?: PanelType;
  fluxCode: string;
  onPanelTypeChange?: (panelType: PanelType) => void;
}

export default function GrafanaPanel({
  panelData,
  panelLoading,
  panelError,
  viewType,
  panelType,
  onPanelTypeChange,
}: GrafanaPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const cachedUrlRef = useRef<string>("");

  // Memoize the URL generation to prevent unnecessary recalculations
  // The embedUrl from backend already contains the correct time range parameters
  // We only append the theme parameter here
  const finalUrl = useMemo(() => {
    if (!panelData) return "";

    const baseUrl = (panelData as {embedUrl: string}).embedUrl;
    const themeParam = "&theme=light";

    // Debug logging
    if (process.env.NODE_ENV === "development") {
      // eslint-disable-next-line no-console
      console.log("[GrafanaPanel] Using embed URL from backend:", {
        viewType,
        baseUrl,
        finalUrl: baseUrl + themeParam,
      });
    }

    return baseUrl + themeParam;
  }, [panelData, viewType]);

  // Update iframe src only when URL actually changes
  useEffect(() => {
    if (iframeRef.current && finalUrl && finalUrl !== cachedUrlRef.current) {
      iframeRef.current.src = finalUrl;
      cachedUrlRef.current = finalUrl;
    }
  }, [finalUrl]);

  if (panelLoading) {
    return (
      <div className="flex items-center justify-center h-64 border border-slate-200 rounded-lg bg-slate-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
          <p className="text-slate-600">Creating Grafana panel...</p>
        </div>
      </div>
    );
  }

  if (panelError) {
    return (
      <div className="flex items-center justify-center h-64 border border-red-200 rounded-lg bg-red-50">
        <div className="text-center">
          <div className="text-red-600 mb-2">⚠️</div>
          <p className="text-red-600">Error: {panelError}</p>
        </div>
      </div>
    );
  }

  if (!panelData) {
    return (
      <div className="flex items-center justify-center h-64 border border-slate-200 rounded-lg bg-slate-50">
        <p className="text-slate-600">No panel data available</p>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden relative">
      <div className="h-96">
        <iframe
          ref={iframeRef}
          className="w-full h-full border-0"
          title={`Grafana ${viewType} panel${panelType ? ` (${panelType})` : ""}`}
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
        {/* Panel Type Selector - only show for graph view when panelType and onPanelTypeChange are available */}
        {viewType === "graph" && panelType && onPanelTypeChange && (
          <PanelTypeSelector
            panelType={panelType}
            onPanelTypeChange={onPanelTypeChange}
            disabled={panelLoading || !!panelError}
          />
        )}
      </div>
    </div>
  );
}
