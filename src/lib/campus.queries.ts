import { queryOptions } from "@tanstack/react-query";

import { getAgentLogs, getFoundItems, getMyCases, getStats } from "./campus.functions";

export const foundItemsQuery = queryOptions({
  queryKey: ["found-items"],
  queryFn: () => getFoundItems(),
  refetchInterval: 8000,
  retry: 2,
  retryDelay: 400,
});

export const agentLogsQuery = queryOptions({
  queryKey: ["agent-logs"],
  queryFn: () => getAgentLogs(),
  refetchInterval: 1500,
  retry: 2,
  retryDelay: 400,
});

export const myCasesQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["my-cases", clientId],
    queryFn: () => getMyCases({ data: { clientId } }),
    refetchInterval: 5000,
    retry: 1,
  });

export const statsQuery = queryOptions({
  queryKey: ["stats"],
  queryFn: () => getStats(),
  refetchInterval: 5000,
  retry: 2,
  retryDelay: 400,
});
