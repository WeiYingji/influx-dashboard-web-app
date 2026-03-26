// frontend/app/components/QueryBuilder/FluxPreview.tsx
import {useState} from "react";
import {QueryAPI} from "~/lib/api/query";
import type {ExecuteQueryResponse} from "~/lib/api/types";

interface FluxPreviewProps {
  fluxCode: string;
  building: boolean;
  buildError: string | null;
  isQueryReady: boolean;
}

export default function FluxPreview({
  fluxCode,
  building,
  buildError,
  isQueryReady,
}: FluxPreviewProps) {
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<ExecuteQueryResponse | null>(null);

  const fluxHeader = (() => {
    if (!isQueryReady) return "Flux Preview";
    if (building) return "Flux Preview (building...)";
    if (buildError) return "Flux Preview (error)";
    return "Flux Preview";
  })();

  async function handleExecute() {
    setRunning(true);
    setRunError(null);
    setResult(null);
    try {
      const data = await QueryAPI.executeFlux(fluxCode);
      setResult(data);
    } catch (e: unknown) {
      const error = e as Error;
      setRunError(error?.message || "Execute failed");
    } finally {
      setRunning(false);
    }
  }

  const hasResult = Boolean(result);

  return (
    <div className="rounded-xl bg-[#0B0F19] text-white p-4 text-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold">{fluxHeader}</div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-50"
            onClick={() => navigator.clipboard.writeText(fluxCode)}
            disabled={!isQueryReady || !fluxCode || fluxCode.startsWith("//")}
            title="Copy flux to clipboard"
          >
            Copy
          </button>
          {/* <button
            type="button"
            className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50"
            onClick={handleExecute}
            disabled={
              !isQueryReady || building || running || !fluxCode || fluxCode.startsWith("//")
            }
            title="Execute flux"
          >
            {running ? "Running..." : "Run"}
          </button> */}
        </div>
      </div>

      {buildError && <div className="text-red-300">{buildError}</div>}

      <pre className="whitespace-pre-wrap bg-black/40 rounded p-3 font-mono overflow-auto">
        {fluxCode}
      </pre>

      {runError && <div className="text-red-300">{runError}</div>}

      {hasResult && (
        <div className="space-y-2">
          <div className="font-semibold">Execution Result</div>
          <pre className="whitespace-pre-wrap bg-black/30 rounded p-3 overflow-auto">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
