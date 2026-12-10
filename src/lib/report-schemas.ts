import { z } from "zod";

import { QUESTION_COUNT, contactProblem } from "./campus";
import { proofFramesSchema } from "./ownership-proof";

/** Server-side input rules for every visitor action; the forms mirror them. */
const clientId = z.string().uuid();
const matchId = z.string().uuid();
const image = z
  .string()
  .max(4_000_000)
  .regex(/^data:image\/(jpeg|png|webp);base64,/);
const short = z.string().trim().max(120);
const when = z.string().datetime();
const contact = short.refine(
  (v) => contactProblem(v) === null,
  "Enter an email address or phone number",
);

export const visitorSchema = z.object({ clientId });
export const matchActionSchema = z.object({ clientId, matchId });

export const foundReportSchema = z.object({
  clientId,
  image,
  note: z.string().trim().max(600),
  location: short.min(2),
  foundAt: when,
  finderName: short,
  finderContact: contact,
});

export const lostReportSchema = z
  .object({
    clientId,
    image: image.nullable(),
    description: z.string().trim().max(800),
    location: short.min(2),
    lostAt: when,
    ownerName: short,
    ownerContact: contact,
  })
  .refine((v) => v.image !== null || v.description.length >= 5, "Add a photo or a description");

export const verificationAnswerSchema = z.object({
  clientId,
  matchId,
  answers: z.array(z.string().trim().min(1).max(200)).length(QUESTION_COUNT),
  proof: proofFramesSchema.default([]),
  localTime: z.string().max(80),
});
