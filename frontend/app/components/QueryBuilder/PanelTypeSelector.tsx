import {ChevronDown} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import type {PanelType} from "./types";

interface PanelTypeSelectorProps {
  panelType: PanelType;
  onPanelTypeChange: (panelType: PanelType) => void;
  disabled?: boolean;
}

const PANEL_TYPE_LABELS: Record<PanelType, string> = {
  timeseries: "Time Series",
  heatmap: "Heatmap",
  histogram: "Histogram",
  stat: "Stat",
  gauge: "Gauge",
  bargauge: "Bar Gauge",
  barchart: "Bar Chart",
};

export default function PanelTypeSelector({
  panelType,
  onPanelTypeChange,
  disabled = false,
}: PanelTypeSelectorProps) {
  return (
    <div className="absolute top-2 right-2 z-10">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            disabled={disabled}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            data-name="panel_type_selector"
          >
            <span className="font-medium">{PANEL_TYPE_LABELS[panelType]}</span>
            <ChevronDown className="w-4 h-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuRadioGroup
            value={panelType}
            onValueChange={(value) => onPanelTypeChange(value as PanelType)}
          >
            {Object.entries(PANEL_TYPE_LABELS).map(([type, label]) => (
              <DropdownMenuRadioItem key={type} value={type}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
