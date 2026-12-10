import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import type { AgentLog } from "./campus";

const SESSION_KEY = "findlink-session-log-ids";
const GRACE_MS = 1500;

type CaptureWindow = { afterId: number; closedAt: number | null };

export type SimulatedStats = { matches: number; returned: number; blocked: number };
const EMPTY_SIM_STATS: SimulatedStats = { matches: 0, returned: 0, blocked: 0 };

let windows: CaptureWindow[] = [];
let sessionIds = new Set<number>();
let simulatedLogs: AgentLog[] = [];
let simulatedStats: SimulatedStats = { ...EMPTY_SIM_STATS };
let hydrated = false;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function appendSimulatedLog(entry: Omit<AgentLog, "id" | "createdAt">): AgentLog {
  const id = -(simulatedLogs.length + 1);
  const log: AgentLog = {
    id,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  simulatedLogs = [...simulatedLogs, log];
  sessionIds.add(id);
  notify();
  return log;
}

export function setSimulatedStats(patch: Partial<SimulatedStats>) {
  simulatedStats = {
    matches: patch.matches ?? simulatedStats.matches,
    returned: patch.returned ?? simulatedStats.returned,
    blocked: patch.blocked ?? simulatedStats.blocked,
  };
  notify();
}

export function clearSimulatedLogs() {
  simulatedLogs = [];
  simulatedStats = { ...EMPTY_SIM_STATS };
  for (const id of [...sessionIds]) {
    if (id < 0) sessionIds.delete(id);
  }
  notify();
}

export function useSimulatedLogs(): AgentLog[] {
  const [logs, setLogs] = useState<AgentLog[]>(() => simulatedLogs);
  useEffect(() => {
    setLogs(simulatedLogs);
    const onChange = () => setLogs(simulatedLogs);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return logs;
}

export function useSimulatedStats(): SimulatedStats {
  const [stats, setStats] = useState<SimulatedStats>(() => simulatedStats);
  useEffect(() => {
    setStats(simulatedStats);
    const onChange = () => setStats(simulatedStats);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return stats;
}

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      sessionIds = new Set(parsed.filter((n): n is number => typeof n === "number"));
    }
  } catch {
    /* sessionStorage unavailable */
  }
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    // Keep only the latest 200 session log ids so storage stays bounded.
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify([...sessionIds].slice(-200)));
  } catch {
    /* sessionStorage unavailable */
  }
}

export function latestAgentLogId(qc: QueryClient): number {
  const logs = qc.getQueryData<AgentLog[]>(["agent-logs"]);
  return logs?.reduce((max, l) => Math.max(max, l.id), 0) ?? 0;
}

/**
 * Opens a capture window for logs generated while an action from this tab runs.
 * Call the returned finisher after `agent-logs` has been invalidated/refetched.
 */
export function beginSessionFeedCapture(afterId: number): (closedAt?: number) => void {
  const win: CaptureWindow = { afterId, closedAt: null };
  windows.push(win);
  return (closedAt = Date.now()) => {
    win.closedAt = closedAt;
  };
}

/** Records any logs emitted during active/recently-closed capture windows as belonging to this session. */
export function reconcileSessionLogs(logs: AgentLog[], now = Date.now()): Set<number> {
  hydrate();
  windows = windows.filter((w) => w.closedAt === null || now - w.closedAt <= GRACE_MS);
  if (windows.length === 0) return sessionIds;

  const minAfterId = windows.reduce((min, w) => Math.min(min, w.afterId), Infinity);
  let changed = false;
  for (const log of logs) {
    if (log.id > minAfterId && !sessionIds.has(log.id)) {
      sessionIds.add(log.id);
      changed = true;
    }
  }
  if (changed) {
    persist();
    notify();
  }
  return sessionIds;
}

export function resetSessionFeedTracker() {
  windows = [];
  sessionIds = new Set();
  simulatedLogs = [];
  simulatedStats = { ...EMPTY_SIM_STATS };
  hydrated = true;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* sessionStorage unavailable */
    }
  }
  notify();
}

function setsEqual(a: Set<number>, b: Set<number>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

export function useSessionLogIds(logs: AgentLog[]): Set<number> {
  const [ids, setIds] = useState<Set<number>>(() => new Set(sessionIds));

  useEffect(() => {
    hydrate();
    const next = reconcileSessionLogs(logs);
    setIds((prev) => (setsEqual(prev, next) ? prev : new Set(next)));
  }, [logs]);

  useEffect(() => {
    const onChange = () =>
      setIds((prev) => (setsEqual(prev, sessionIds) ? prev : new Set(sessionIds)));
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return ids;
}

/** Wraps an agent-triggering mutation so logs created during it highlight as this session's steps. */
export function useTrackAgentAction() {
  const qc = useQueryClient();
  return useCallback(
    async <T>(run: () => Promise<T>): Promise<T> => {
      const finish = beginSessionFeedCapture(latestAgentLogId(qc));
      try {
        return await run();
      } finally {
        await qc.invalidateQueries({ queryKey: ["agent-logs"] });
        finish();
      }
    },
    [qc],
  );
}
