import { useCallback, useEffect, useRef, useState } from "react";

export type ToastTone = "success" | "danger";

export interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const sequence = useRef(0);

  const showToast = useCallback(
    (message: string, tone: ToastTone = "success") => {
      sequence.current += 1;
      setToast({ id: sequence.current, message, tone });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return { toast, showToast };
}
