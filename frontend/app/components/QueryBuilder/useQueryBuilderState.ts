import React from "react";
import {QueryAPI} from "~/lib/api/query";
import type {ExecuteQueryResponse} from "~/lib/api/types";
import type {PanelType, QueryParameters, SubQueryState, ViewType} from "./types";

export const FLUX_PLACEHOLDER = "// Configure your query and click 'Run' to generate Flux code";

// Helper function to create a stable serialization for comparison
const stableStringify = (obj: unknown): string => {
  if (obj === null) return "null";
  if (obj === undefined) return "null";
  if (typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) {
    return "[" + obj.map(stableStringify).join(",") + "]";
  }
  // Sort object keys for stable serialization
  const keys = Object.keys(obj).sort();
  const pairs = keys.map((key) => {
    const value = (obj as Record<string, unknown>)[key];
    return JSON.stringify(key) + ":" + stableStringify(value);
  });
  return "{" + pairs.join(",") + "}";
};

const createDefaultSubQuery = (index: number): SubQueryState => ({
  id: `${index}`,
  title: `SubQuery -${index}`,
  bucket: "",
  measurement: "",
  fields: [],
  filters: [],
  groupBy: [],
  calculation: undefined,
  time: {kind: "relative" as const, value: "-30d"},
  limit: 1000,
  viewType: "table",
  tags: [],
});

type QueryApi = Pick<typeof QueryAPI, "executeFluxWithPanel" | "buildFlux" | "buildUnionFlux">;

interface UseQueryBuilderStateArgs {
  params?: QueryParameters;
  onParamsChange?: (params: QueryParameters) => void;
}

interface UseQueryBuilderStateOptions {
  queryApi?: QueryApi;
}

export const useQueryBuilderState = (
  {params, onParamsChange}: UseQueryBuilderStateArgs,
  options?: UseQueryBuilderStateOptions,
) => {
  const {queryApi = QueryAPI} = options ?? {};

  // ============ STATE ============

  // Query configuration state (affects "unsaved")
  const [subQueries, setSubQueries] = React.useState<SubQueryState[]>(() => {
    if (params?.query?.subQueries && params.query.subQueries.length > 0) {
      return params.query.subQueries;
    }
    return [createDefaultSubQuery(1)];
  });

  // Last execution results (from clicking "Run")
  const [lastRun, setLastRun] = React.useState<QueryParameters["lastRun"]>(
    params?.lastRun ?? undefined,
  );

  // UI preferences (doesn't affect "unsaved")
  const [viewType, setViewType] = React.useState<ViewType>(params?.ui?.viewType ?? "table");
  const [panelType, setPanelType] = React.useState<PanelType>(
    params?.ui?.panelType ?? "timeseries",
  );

  // Execution status
  const [building, setBuilding] = React.useState(false);
  const [buildError, setBuildError] = React.useState<string | null>(null);
  const [tablePanelLoading, setTablePanelLoading] = React.useState(false);
  const [graphPanelLoading, setGraphPanelLoading] = React.useState(false);
  const [tablePanelError, setTablePanelError] = React.useState<string | null>(null);
  const [graphPanelError, setGraphPanelError] = React.useState<string | null>(null);

  // ============ REFS FOR CALLBACKS ============

  const onParamsChangeRef = React.useRef(onParamsChange);
  React.useEffect(() => {
    onParamsChangeRef.current = onParamsChange;
  }, [onParamsChange]);

  // Track last emitted params to prevent infinite loops
  const lastEmittedParamsRef = React.useRef<string>("");
  const lastReceivedParamsRef = React.useRef<string>("");
  const isLoadingFromProps = React.useRef(true); // Start as true for initial mount

  // ============ LOAD FROM PROPS ============

  React.useEffect(() => {
    if (!params) {
      // For new queries without params, allow emitting after mount
      isLoadingFromProps.current = false;
      return;
    }

    // Serialize the incoming params to check if they're actually different
    const serialized = stableStringify(params);

    // If the params haven't changed from last time, don't reload
    if (serialized === lastReceivedParamsRef.current) {
      return;
    }

    // If these params match what we just emitted, don't reload (avoid echo)
    if (serialized === lastEmittedParamsRef.current) {
      lastReceivedParamsRef.current = serialized;
      return;
    }

    isLoadingFromProps.current = true;
    lastReceivedParamsRef.current = serialized;

    // Load query configuration
    if (params.query?.subQueries && params.query.subQueries.length > 0) {
      setSubQueries(params.query.subQueries);
    }

    // Load last execution results
    setLastRun(params.lastRun ?? undefined);

    // Load UI preferences
    setViewType(params.ui?.viewType ?? "table");
    setPanelType(params.ui?.panelType ?? "timeseries");

    // Allow emitting changes after load completes
    // Use microtask (Promise) instead of setTimeout for faster execution
    Promise.resolve().then(() => {
      isLoadingFromProps.current = false;
    });
  }, [params]);

  // ============ EMIT TO PROPS ============

  React.useEffect(() => {
    if (isLoadingFromProps.current) {
      return;
    }

    const newParams: QueryParameters = {
      query: {
        subQueries,
      },
      lastRun: lastRun || undefined,
      ui: {
        viewType,
        panelType,
      },
    };

    // Use stable serialization to catch equivalent objects
    const serialized = stableStringify(newParams);

    if (serialized === lastEmittedParamsRef.current) {
      return; // Don't emit if nothing changed
    }

    lastEmittedParamsRef.current = serialized;
    onParamsChangeRef.current?.(newParams);
  }, [subQueries, lastRun, viewType, panelType]);

  // ============ COMPUTED STATE ============

  const legacyState = React.useMemo(() => {
    if (subQueries.length === 0) return null;
    const first = subQueries[0];
    return {
      bucket: first.bucket,
      measurement: first.measurement,
      fields: first.fields,
      filters: first.filters,
      groupBy: first.groupBy,
      calculation: first.calculation,
      time: first.time,
      limit: first.limit,
      tags: first.tags,
      tagFilters: first.tagFilters,
      rename: first.rename,
      pivot: first.pivot,
    };
  }, [subQueries]);

  const isQueryReady = React.useMemo(() => {
    if (subQueries.length > 1) {
      return subQueries.every((sq) => sq.bucket && sq.measurement);
    }
    return Boolean(legacyState?.bucket && legacyState?.measurement);
  }, [subQueries, legacyState]);

  const summary = React.useMemo(() => {
    const totalFields = subQueries.reduce((sum, sq) => sum + sq.fields.length, 0);
    const totalFilters = subQueries.reduce(
      (sum, sq) =>
        sum +
        sq.filters.reduce(
          (count: number, group: {rows?: unknown[]}) => count + (group?.rows?.length || 0),
          0,
        ),
      0,
    );
    return `${subQueries.length} SubQueries   |   Fields: ${totalFields} · Filters: ${totalFilters}`;
  }, [subQueries]);

  // ============ ACTIONS ============

  const addSubQuery = React.useCallback(() => {
    setSubQueries((prev) => [
      ...prev,
      {
        ...createDefaultSubQuery(prev.length + 1),
        id: Date.now().toString(),
      },
    ]);
  }, []);

  const updateSubQuery = React.useCallback((id: string, updates: Partial<SubQueryState>) => {
    setSubQueries((prev) => prev.map((sq) => (sq.id === id ? {...sq, ...updates} : sq)));
  }, []);

  const removeSubQuery = React.useCallback((id: string) => {
    setSubQueries((prev) => prev.filter((sq) => sq.id !== id));
  }, []);

  const changeViewType = React.useCallback((nextViewType: ViewType) => {
    setViewType(nextViewType);
  }, []);

  const changePanelType = React.useCallback((newPanelType: PanelType) => {
    setPanelType(newPanelType);
  }, []);

  const triggerQuery = React.useCallback(
    async (operationType?: "run" | "union" | "join" | null) => {
      if (!isQueryReady || !legacyState) {
        setBuildError("Please select bucket and measurement");
        return;
      }

      setBuilding(true);
      setBuildError(null);

      try {
        // 1. Build flux code
        let flux: string;
        if (operationType === "union" && subQueries.length > 1) {
          const allSubQueriesReady = subQueries.every((sq) => sq.bucket && sq.measurement);
          if (!allSubQueriesReady) {
            setBuildError("All subqueries need bucket and measurement for union");
            return;
          }
          flux = await queryApi.buildUnionFlux(subQueries);
        } else {
          flux = await queryApi.buildFlux(legacyState);
        }

        if (!flux) {
          setBuildError("Failed to generate Flux code");
          return;
        }

        // 2. Execute for both panels in parallel
        setTablePanelLoading(true);
        setGraphPanelLoading(true);
        setTablePanelError(null);
        setGraphPanelError(null);

        const [tableResult, graphResult] = await Promise.all([
          queryApi
            .executeFluxWithPanel(flux, "table")
            .catch((error: unknown) => {
              const errorMessage =
                error instanceof Error ? error.message : "Failed to create table panel";
              setTablePanelError(errorMessage);
              return null;
            })
            .finally(() => setTablePanelLoading(false)),

          queryApi
            .executeFluxWithPanel(flux, panelType)
            .catch((error: unknown) => {
              const errorMessage =
                error instanceof Error ? error.message : "Failed to create graph panel";
              setGraphPanelError(errorMessage);
              return null;
            })
            .finally(() => setGraphPanelLoading(false)),
        ]);

        // 3. Store results if both succeeded
        if (tableResult?.embedUrl && graphResult?.embedUrl) {
          setLastRun({
            fluxCode: flux,
            timestamp: new Date().toISOString(),
            timeRange: legacyState.time,
            panels: {
              tableUrl: tableResult.embedUrl,
              graphUrl: graphResult.embedUrl,
              graphPanelType: panelType,
            },
          });
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Failed to build Flux";
        setBuildError(errorMessage);
      } finally {
        setBuilding(false);
      }
    },
    [isQueryReady, legacyState, subQueries, queryApi, panelType],
  );

  // Build Flux code only (without executing)
  // const buildFluxOnly = React.useCallback(async () => {
  //   if (!isQueryReady || !legacyState) {
  //     setBuildError("Please select bucket and measurement");
  //     return;
  //   }

  //   setBuilding(true);
  //   setBuildError(null);

  //   try {
  //     const flux = await queryApi.buildFlux(legacyState);

  //     if (!flux) {
  //       setBuildError("Failed to generate Flux code");
  //       return;
  //     }

  //     // Update the fluxCode by storing it in lastRun (without panel execution)
  //     setLastRun((prev) =>
  //       prev
  //         ? {
  //             ...prev,
  //             fluxCode: flux,
  //           }
  //         : {
  //             fluxCode: flux,
  //             timestamp: new Date().toISOString(),
  //             timeRange: legacyState.time,
  //             panels: {
  //               tableUrl: "",
  //               graphUrl: "",
  //               graphPanelType: panelType,
  //             },
  //           },
  //     );
  //   } catch (error: unknown) {
  //     const errorMessage = error instanceof Error ? error.message : "Failed to build Flux";
  //     setBuildError(errorMessage);
  //   } finally {
  //     setBuilding(false);
  //   }
  // }, [isQueryReady, legacyState, queryApi, panelType]);

  // ============ MEMOIZED PANEL DATA ============

  // Memoize panel data to prevent unnecessary re-renders of GrafanaPanel
  const tablePanelData = React.useMemo(
    () =>
      lastRun ? ({success: true, embedUrl: lastRun.panels.tableUrl} as ExecuteQueryResponse) : null,
    [lastRun],
  );

  const graphPanelData = React.useMemo(
    () =>
      lastRun
        ? ({
            success: true,
            embedUrl: lastRun.panels.graphUrl,
            panelType: lastRun.panels.graphPanelType,
          } as ExecuteQueryResponse)
        : null,
    [lastRun],
  );

  // ============ RETURN STATE & ACTIONS ============

  return {
    // Query state
    subQueries,
    addSubQuery,
    updateSubQuery,
    removeSubQuery,
    summary,

    // Execution results
    fluxCode: lastRun?.fluxCode ?? FLUX_PLACEHOLDER,
    tablePanelData,
    graphPanelData,
    executedTimeRange: lastRun?.timeRange,

    // UI preferences
    viewType,
    changeViewType,
    panelType,
    changePanelType,

    // Execution control
    triggerQuery,
    // buildFluxOnly,
    building,
    buildError,
    isQueryReady,

    // Panel status
    tablePanelLoading,
    tablePanelError,
    graphPanelLoading,
    graphPanelError,
  };
};
