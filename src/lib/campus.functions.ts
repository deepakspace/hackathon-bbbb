import { createServerFn } from "@tanstack/react-start";

import {
  AgentFailure,
  campusStats,
  resetVisitor,
  gradeVerification,
  listAgentLogs,
  listFoundItems,
  markReturned,
  myCases,
  reportFound,
  reportLost,
  startVerification,
} from "./agents.server";
import {
  foundReportSchema,
  lostReportSchema,
  matchActionSchema,
  verificationAnswerSchema,
  visitorSchema,
} from "./report-schemas";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof AgentFailure) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Something went wrong on our side. Please try again." };
  }
}

export const getFoundItems = createServerFn({ method: "GET" }).handler(() => listFoundItems());
export const getAgentLogs = createServerFn({ method: "GET" }).handler(() => listAgentLogs());

export const getMyCases = createServerFn({ method: "GET" })
  .inputValidator((d) => visitorSchema.parse(d))
  .handler(({ data }) => myCases(data.clientId));

export const submitFound = createServerFn({ method: "POST" })
  .inputValidator((d) => foundReportSchema.parse(d))
  .handler(({ data }) => run(() => reportFound(data)));

export const submitLost = createServerFn({ method: "POST" })
  .inputValidator((d) => lostReportSchema.parse(d))
  .handler(({ data }) => run(() => reportLost(data)));

export const beginVerification = createServerFn({ method: "POST" })
  .inputValidator((d) => matchActionSchema.parse(d))
  .handler(({ data }) =>
    run(() => startVerification(data.matchId, data.clientId, data.deviceHash)),
  );

export const answerVerification = createServerFn({ method: "POST" })
  .inputValidator((d) => verificationAnswerSchema.parse(d))
  .handler(({ data }) => run(() => gradeVerification(data)));

export const confirmReturned = createServerFn({ method: "POST" })
  .inputValidator((d) => matchActionSchema.parse(d))
  .handler(({ data }) => run(() => markReturned(data.matchId, data.clientId, data.pin)));

export const getStats = createServerFn({ method: "GET" }).handler(() => campusStats());

export const resetMyDemo = createServerFn({ method: "POST" })
  .inputValidator((d) => visitorSchema.parse(d))
  .handler(({ data }) => run(() => resetVisitor(data.clientId)));
