/**
 * POST /api/v1/agent/interpret core (spec §4.1, §11).
 *
 * 1. Deterministic parser first: no model call when it already understands the input.
 * 2. Claude fallback only for fields the parser could not read.
 * 3. Model output is schema-validated and can only FILL missing fields; it never
 *    overrides what the deterministic parser found.
 * 4. Nothing is saved here: the caller shows the confirmation and saves on approval.
 * 5. If the model is down or returns garbage, the deterministic result stands (resilience).
 */
import { LlmCommitmentSchema, type LlmExtractor } from "./llm-schema.js";
import { buildCommitment, parseCommitmentIt, type ParseOptions, type ParsedCommitment } from "./parse-it.js";
import { isoDate, localParts } from "./time.js";

const WEEKDAYS_IT = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

export interface InterpretResult {
  commitment: ParsedCommitment;
  source: "deterministic" | "deterministic+llm";
  llmError?: string;
}

export async function interpret(
  transcript: string,
  opts: ParseOptions,
  extractor?: LlmExtractor,
): Promise<InterpretResult> {
  const base = parseCommitmentIt(transcript, opts);
  if (base.missing.length === 0 || !extractor) {
    return { commitment: base, source: "deterministic" };
  }

  const now = localParts(opts.now, opts.timeZone);
  let raw: unknown;
  try {
    raw = await extractor.extract({
      transcript,
      today: isoDate(now),
      weekday: WEEKDAYS_IT[now.weekday] ?? "",
      timeZone: opts.timeZone,
    });
  } catch (err) {
    return { commitment: base, source: "deterministic", llmError: String(err) };
  }

  const parsed = LlmCommitmentSchema.safeParse(raw);
  if (!parsed.success) {
    return { commitment: base, source: "deterministic", llmError: "invalid_llm_output" };
  }
  const llm = parsed.data;
  const merged = buildCommitment(
    {
      title: base.title ?? llm.title,
      area: base.area !== "other" ? base.area : llm.area,
      date: base.date ?? llm.date,
      startTime: base.startTime ?? llm.startTime,
      endTime: base.endTime ?? llm.endTime,
      durationMinutes: base.durationMinutes ?? llm.durationMinutes,
    },
    opts,
    base.ambiguities.filter((a) => a.kind !== "nonexistent_local_time"),
  );
  return { commitment: merged, source: "deterministic+llm" };
}
