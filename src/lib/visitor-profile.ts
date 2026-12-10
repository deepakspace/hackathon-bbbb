import { z } from "zod";

export const PROFILE_KEY = "campustrace-profile";
export const profileSchema = z.object({
  name: z.string().trim().max(100),
  email: z.union([z.literal(""), z.email()]),
  phone: z.string().trim().max(30),
});
export type VisitorProfile = z.infer<typeof profileSchema>;
export const EMPTY_PROFILE: VisitorProfile = { name: "", email: "", phone: "" };

export function parseProfile(value: string | null): VisitorProfile {
  if (!value) return { ...EMPTY_PROFILE };
  try {
    const result = profileSchema.safeParse(JSON.parse(value));
    return result.success ? result.data : { ...EMPTY_PROFILE };
  } catch {
    return { ...EMPTY_PROFILE };
  }
}
