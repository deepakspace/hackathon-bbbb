import { queryOptions } from "@tanstack/react-query";

import { getAgentLogs, getFoundItems, getMyCases, getStats } from "./campus.functions";

export const foundItemsQuery = queryOptions({
  queryKey: ["found-items"],
  queryFn: () => getFoundItems(),
  staleTime: 15_000,
  refetchInterval: 15_000,
  refetchIntervalInBackground: false,
  retry: 2,
  retryDelay: 400,
});

export const agentLogsQuery = queryOptions({
  queryKey: ["agent-logs"],
  queryFn: () => getAgentLogs(),
  staleTime: 12_000,
  refetchInterval: 4_500,
  refetchIntervalInBackground: false,
  retry: 2,
  retryDelay: 400,
});

export const myCasesQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["my-cases", clientId],
    queryFn: () => getMyCases({ data: { clientId } }),
    staleTime: 5_000,
    refetchInterval: 8_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });

export const statsQuery = queryOptions({
  queryKey: ["stats"],
  queryFn: () => getStats(),
  staleTime: 12_000,
  refetchInterval: 10_000,
  refetchIntervalInBackground: false,
  retry: 2,
  retryDelay: 400,
});
