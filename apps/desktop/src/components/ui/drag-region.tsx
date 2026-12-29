/**
 * Marks its children as a Tauri window drag region.
 *
 * Uses `data-tauri-drag-region="deep"` so clicks anywhere in the subtree
 * initiate window dragging. Only use this around purely decorative or
 * non-interactive content — interactive children (buttons, inputs, popups)
 * must stay outside to avoid having their pointer events eaten by Tauri's
 * drag handler.
 */
import type { ComponentPropsWithoutRef, ElementType } from "react";

type DragRegionOwnProps<T extends ElementType> = {
  /** Rendered element. Defaults to `"div"`. */
  as?: T;
};

type DragRegionProps<T extends ElementType = "div"> = DragRegionOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof DragRegionOwnProps<T>>;

export function DragRegion<T extends ElementType = "div">({
  as,
  ...props
}: DragRegionProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return <Tag data-tauri-drag-region="deep" {...props} />;
}
