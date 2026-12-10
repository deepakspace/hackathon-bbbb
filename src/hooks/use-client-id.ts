import { useEffect, useState } from "react";

const KEY = "campustrace-client-id";

/** Anonymous per-browser id that ties a visitor to their reports and alerts (no sign-in). */
export function useClientId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let v = window.localStorage.getItem(KEY);
    if (!v) {
      v = crypto.randomUUID();
      window.localStorage.setItem(KEY, v);
    }
    setId(v);
  }, []);
  return id;
}
