import { z } from "zod";
import { AREAS } from "./parse-it.js";

/**
 * Schema the LLM fallback must satisfy. Output that fails validation is discarded
 * (spec §18.6): the model can only fill fields, never invent state.
 */
export const LlmCommitmentSchema = z.object({
  title: z.string().min(1).max(200).nullable(),
  area: z.enum(AREAS),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  durationMinutes: z.number().int().positive().max(24 * 60).nullable(),
});
export type LlmCommitment = z.infer<typeof LlmCommitmentSchema>;

export interface LlmExtractRequest {
  transcript: string;
  /** Today's date in the user's timezone, YYYY-MM-DD, so relative dates resolve. */
  today: string;
  weekday: string;
  timeZone: string;
}

/** Anything that can turn a transcript into candidate fields (Claude, a stub in tests). */
export interface LlmExtractor {
  extract(req: LlmExtractRequest): Promise<unknown>;
}
