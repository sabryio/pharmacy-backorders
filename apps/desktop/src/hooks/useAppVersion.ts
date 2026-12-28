import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";

export function useAppVersion(
  readVersion: () => Promise<string> = getVersion,
): string | null {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    readVersion()
      .then((next) => {
        if (active) setVersion(next);
      })
      .catch((error: unknown) => {
        console.error("Could not read the application version", error);
      });
    return () => {
      active = false;
    };
  }, [readVersion]);

  return version;
}
