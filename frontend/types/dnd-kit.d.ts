// Minimal ambient types for @dnd-kit/core to satisfy the compiler
// Only what we use in FileTree is declared here.
declare module "@dnd-kit/core" {
  import type * as React from "react";
  export interface PointerSensorOptions {
    activationConstraint?: {
      distance?: number;
    };
  }
  export const DndContext: React.FC<{
    sensors?: unknown;
    onDragEnd?: (event: DragEndEvent) => void;
    onDragStart?: (event: unknown) => void;
    onDragOver?: (event: {over: {id: string | number} | null}) => void;
    children?: React.ReactNode;
    collisionDetection?: unknown;
  }>;
  export const DragOverlay: React.FC<{
    children?: React.ReactNode;
    dropAnimation?: unknown;
  }>;
  export const PointerSensor: unknown;
  export function useSensor(sensor: unknown, options?: PointerSensorOptions): unknown;
  export function useSensors(...sensors: unknown[]): unknown;
  export const DragOverlay: React.FC<{children?: React.ReactNode; dropAnimation?: unknown}>;
  export interface DragEndEvent {
    active: {id: string | number};
    over: {id: string | number} | null;
  }
  export function useDraggable(options: {id: string | number}): {
    attributes: Record<string, unknown>;
    listeners: Record<string, unknown>;
    setNodeRef: (el: HTMLElement | null) => void;
  };
  export function useDroppable(options: {id: string | number}): {
    isOver: boolean;
    setNodeRef: (el: HTMLElement | null) => void;
  };
}
