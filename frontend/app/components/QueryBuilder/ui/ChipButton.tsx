import React from "react";

export default function ChipButton({
  icon,
  children,
  onClick,
}: React.PropsWithChildren<{
  icon?: React.ReactNode;
  onClick?: () => void;
}>) {
  // Figure 2 style: transparent background, no capsule, auto width/height
  const baseButtonStyle: React.CSSProperties = {
    background: "transparent",
    border: "none",
    padding: 0,
    margin: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 12, // spacing between icon and text
    cursor: "pointer",
  };

  const labelStyle: React.CSSProperties = {
    fontFamily:
      "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial",
    fontWeight: 500,
    fontSize: 15,
    lineHeight: "150%",
    color: "#000000",
    whiteSpace: "nowrap",
    letterSpacing: 0,
    verticalAlign: "middle",
  };

  // Orange icon color (close to your mock)
  const iconWrapStyle: React.CSSProperties = {
    color: "#F59E0B", // tailwind orange-500
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  };

  // Optional subtle active/hover feedback
  const hoverClass = "hover:opacity-80 focus:opacity-80 active:opacity-70 transition-opacity";

  return (
    <button onClick={onClick} style={baseButtonStyle} className={hoverClass} type="button">
      {icon && <span style={iconWrapStyle}>{icon}</span>}
      <span style={labelStyle}>{children}</span>
    </button>
  );
}
