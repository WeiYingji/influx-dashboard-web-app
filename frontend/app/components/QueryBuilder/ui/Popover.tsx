// frontend/app/components/QueryBuilder/ui/Popover.tsx
import React, {useEffect, useRef} from "react";

export function Popover({
  open,
  onClose,
  anchorClass = "",
  panelClass = "",
  children,
  disableOutsideClick = false,
}: React.PropsWithChildren<{
  open: boolean;
  onClose: () => void;
  anchorClass?: string;
  panelClass?: string;
  disableOutsideClick?: boolean;
}>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!open) return;
      if (disableOutsideClick) return; // Popover component
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, onClose, disableOutsideClick]);

  if (!open) return null;
  return (
    <div className={["absolute z-40", anchorClass].join(" ")} ref={ref}>
      <div
        className={["mt-2 rounded-2xl border border-slate-200 shadow-xl bg-white", panelClass].join(
          " ",
        )}
        style={{
          fontFamily: "Poppins",
          fontWeight: 500,
          fontStyle: "normal",
          fontSize: 14,
          lineHeight: "100%",
          letterSpacing: 0,
          verticalAlign: "middle",
        }}
      >
        {children}
      </div>
    </div>
  );
}
