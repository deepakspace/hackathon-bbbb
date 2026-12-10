import { beforeEach, describe, expect, it } from "vitest";

import type { AgentLog } from "@/lib/campus";
import {
  appendSimulatedLog,
  beginSessionFeedCapture,
  clearSimulatedLogs,
  reconcileSessionLogs,
  resetSessionFeedTracker,
} from "@/lib/session-feed";

function makeLog(id: number, agent = "Vision Agent"): AgentLog {
  return {
    id,
    agent,
    message: `Step ${id}`,
    status: "success",
    createdAt: "2026-12-10T09:00:00Z",
  };
}

beforeEach(() => {
  resetSessionFeedTracker();
});

describe("session feed capture", () => {
  it("highlights only logs created after an action started", () => {
    const finish = beginSessionFeedCapture(10);
    const ids = reconcileSessionLogs([makeLog(9), makeLog(10), makeLog(11), makeLog(12)], 1000);
    expect([...ids]).toEqual([11, 12]);
    finish(1000);
  });

  it("ignores logs arriving after the capture grace window expires", () => {
    const finish = beginSessionFeedCapture(5);
    expect([...reconcileSessionLogs([makeLog(6)], 1000)]).toEqual([6]);
    finish(1000);

    // Within 1500ms grace period: still captured.
    expect([...reconcileSessionLogs([makeLog(6), makeLog(7)], 2000)]).toEqual([6, 7]);

    // After grace period: expired window no longer captures unrelated sample logs.
    expect([...reconcileSessionLogs([makeLog(6), makeLog(7), makeLog(8)], 3000)]).toEqual([6, 7]);
  });

  it("accumulates highlighted ids across multiple actions in the same session", () => {
    const finish1 = beginSessionFeedCapture(1);
    reconcileSessionLogs([makeLog(1), makeLog(2)], 1000);
    finish1(1000);

    const finish2 = beginSessionFeedCapture(5);
    const ids = reconcileSessionLogs([makeLog(2), makeLog(5), makeLog(6)], 5000);
    expect([...ids]).toEqual([2, 6]);
    finish2(5000);
  });

  it("highlights and clears Judge Mode simulated logs without affecting server logs", () => {
    const entry = appendSimulatedLog({
      agent: "Vision Agent",
      message: "[Judge Mode] Simulated step",
      status: "running",
    });
    expect(entry.id).toBeLessThan(0);
    const ids = reconcileSessionLogs([makeLog(1), entry], 1000);
    expect(ids.has(entry.id)).toBe(true);
    clearSimulatedLogs();
    expect(reconcileSessionLogs([makeLog(1)], 1000).has(entry.id)).toBe(false);
  });
});
