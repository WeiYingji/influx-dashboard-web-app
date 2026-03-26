import {X} from "lucide-react";
import {Button} from "./ui/button";
import {PiDotsSixVerticalBold} from "react-icons/pi";

export function InfluxQueryBuilder({title, onRemove}: {title: string; onRemove?: () => void}) {
  return (
    <div className="bg-white rounded-2xl shadow-md overflow-hidden">
      {/* Query Header */}
      <div className="bg-white px-1 py-4 border-b border-[#d9d9d9]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PiDotsSixVerticalBold className="h-6 w-6 text-[#B1C7DF]" />
            <h2 className="text-xl font-semibold text-[#1d3150]">{title}</h2>
          </div>
          {onRemove && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="h-8 w-8 p-0 text-gray-400 hover:text-red-500 hover:bg-red-50"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div>
        <h1 className="text-2xl p-4 font-bold text-gray-900 mb-3">Query Builder Placeholder</h1>
      </div>
    </div>
  );
}
