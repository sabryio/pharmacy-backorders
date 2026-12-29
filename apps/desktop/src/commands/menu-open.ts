import { useEffect, useRef } from "react";
import { useCommandShell } from "./shell-context";

export function useMenuOpenReporter() {
  const { onMenuOpenChange } = useCommandShell();
  const openRef = useRef(false);
  const onMenuOpenChangeRef = useRef(onMenuOpenChange);
  onMenuOpenChangeRef.current = onMenuOpenChange;

  useEffect(() => {
    return () => {
      if (openRef.current) {
        openRef.current = false;
        onMenuOpenChangeRef.current(false);
      }
    };
  }, []);

  return (open: boolean) => {
    if (openRef.current === open) return;
    openRef.current = open;
    onMenuOpenChangeRef.current(open);
  };
}
