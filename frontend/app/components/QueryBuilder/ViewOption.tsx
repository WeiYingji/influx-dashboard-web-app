import type {ViewType} from "./types";

interface ViewOptionProps {
  viewType: ViewType;
  onViewTypeChange: (viewType: ViewType) => void;
}

export default function ViewOption({viewType, onViewTypeChange}: ViewOptionProps) {
  return (
    <div className="relative size-full" data-name="view_option">
      <button
        className={`absolute bottom-0 box-border content-stretch cursor-pointer flex gap-[8px] items-center justify-center left-0 overflow-visible px-[16px] py-0 right-[64.29%] rounded-bl-[8px] rounded-tl-[8px] top-0 ${
          viewType === "table" ? "bg-[#ffcf00]" : "bg-white"
        }`}
        onClick={() => onViewTypeChange("table")}
        data-name="topmenu_tab"
      >
        <div
          aria-hidden="true"
          className="absolute border border-black border-solid inset-0 pointer-events-none rounded-bl-[8px] rounded-tl-[8px]"
        />
        <div className="flex flex-col font-['Inter:Medium',_sans-serif] font-medium justify-center leading-[0] not-italic overflow-ellipsis overflow-hidden relative shrink-0 text-[16px] text-black text-center text-nowrap w-[80px]">
          <p className="[white-space-collapse:collapse] leading-[1.5] overflow-ellipsis overflow-hidden">
            Table
          </p>
        </div>
      </button>

      <div
        className={`absolute bottom-0 box-border content-stretch flex gap-[8px] items-center justify-center left-[35.27%] px-[16px] py-0 right-[29.02%] top-0 ${
          viewType === "graph" ? "bg-[#ffcf00]" : "bg-white"
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute border border-black border-solid inset-0 pointer-events-none"
        />
        <div className="flex flex-col font-['Inter:Medium',_sans-serif] font-medium justify-center leading-[0] not-italic overflow-ellipsis overflow-hidden relative shrink-0 text-[16px] text-black text-center text-nowrap w-[80px]">
          <button
            onClick={() => onViewTypeChange("graph")}
            className="[white-space-collapse:collapse] leading-[1.5] overflow-ellipsis overflow-hidden"
            data-name="topmenu_tab"
          >
            Graph
          </button>
        </div>
      </div>

      <button
        className={`absolute bottom-0 box-border content-stretch cursor-pointer flex gap-[8px] items-center justify-center left-[70.54%] overflow-visible px-[16px] py-0 right-[-6.25%] rounded-br-[8px] rounded-tr-[8px] top-0 ${
          viewType === "flux" ? "bg-[#ffcf00]" : "bg-white"
        }`}
        onClick={() => onViewTypeChange("flux")}
        data-name="topmenu_tab"
      >
        <div
          aria-hidden="true"
          className="absolute border border-black border-solid inset-0 pointer-events-none rounded-br-[8px] rounded-tr-[8px]"
        />
        <div className="flex flex-col font-['Inter:Medium',_sans-serif] font-medium justify-center leading-[0] not-italic overflow-ellipsis overflow-hidden relative shrink-0 text-[16px] text-black text-center text-nowrap w-[85px]">
          <p className="[white-space-collapse:collapse] leading-[1.5] overflow-ellipsis overflow-hidden">
            Flux
          </p>
        </div>
      </button>
    </div>
  );
}
