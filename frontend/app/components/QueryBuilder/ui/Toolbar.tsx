// frontend/app/components/QueryBuilder/ui/Toolbar.tsx
import React from "react";

export default function Toolbar({children}: React.PropsWithChildren) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-2 px-3 bg-white border border-slate-200 rounded-2xl shadow-sm">
      {children}
    </div>
  );
}
