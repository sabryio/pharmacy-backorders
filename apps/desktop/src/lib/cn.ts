export type ClassValue = string | false | null | undefined;

export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}

export const scrollArea =
  "overflow-y-auto scroll-p-1 [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-[3px] [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-scrollbar [&::-webkit-scrollbar-thumb]:bg-clip-content dark:[&::-webkit-scrollbar-thumb]:bg-scrollbar-dark";

export const focusVisual = "focus-visual";
export const focusVisualInset = "focus-visual-inset";
export const focusVisualWithin = "focus-visual-within";
