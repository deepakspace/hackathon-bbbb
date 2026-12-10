import { useEffect, useState } from "react";

import { toLocalInputValue } from "@/lib/datetime";

export function useNowInput(): [string, (v: string) => void] {
  const [v, setV] = useState("");
  useEffect(() => setV(toLocalInputValue(new Date())), []);
  return [v, setV];
}
