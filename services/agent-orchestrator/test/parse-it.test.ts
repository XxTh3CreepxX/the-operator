import { describe, expect, it } from "vitest";
import { interpret, parseCommitmentIt, type LlmExtractor } from "../src/index.js";

// Friday 11 December 2026, 15:26 in Rome.
const opts = { now: new Date("2026-12-11T14:26:00Z"), timeZone: "Europe/Rome" };

describe("parseCommitmentIt: the spec example (§1.2)", () => {
  const r = parseCommitmentIt("Domani ho ripetizioni alle 15:30 per un'ora e mezza.", opts);

  it("extracts date, time, duration, title and area", () => {
    expect(r.date).toBe("2026-12-12");
    expect(r.startTime).toBe("15:30");
    expect(r.durationMinutes).toBe(90);
    expect(r.endTime).toBe("17:00");
    expect(r.title).toBe("Ripetizioni");
    expect(r.area).toBe("study");
  });

  it("converts to UTC using the user's timezone (CET = UTC+1)", () => {
    expect(r.startAt).toBe("2026-12-12T14:30:00.000Z");
    expect(r.endAt).toBe("2026-12-12T16:00:00.000Z");
  });

  it("needs no clarification and produces an Italian confirmation", () => {
    expect(r.missing).toEqual([]);
    expect(r.needsClarification).toBe(false);
    expect(r.confirmationText).toBe("Domani, sabato 12 dicembre: ripetizioni dalle 15:30 alle 17:00.");
  });
});

describe("dates", () => {
  it.each([
    ["Oggi palestra alle 18 per un'ora", "2026-12-11"],
    ["Dopodomani dentista alle 10 per mezz'ora", "2026-12-13"],
    ["Lunedì riunione alle 9 per 45 minuti", "2026-12-14"],
    ["Venerdì calcetto alle 21 per un'ora", "2026-12-18"], // said on a Friday: next Friday
    ["Il 20 dicembre cena alle 20 per due ore", "2026-12-20"],
    ["Il 5 gennaio esame alle 9 per 3 ore", "2027-01-05"], // past this year -> next year
    ["Il 24/12 cena alle 20 per 2 ore", "2026-12-24"],
    ["Tra 3 giorni consegna progetto alle 12 per un'ora", "2026-12-14"],
  ])("%s -> %s", (input, date) => {
    expect(parseCommitmentIt(input, opts).date).toBe(date);
  });

  it("stasera puts a bare hour in the evening without asking", () => {
    const r = parseCommitmentIt("Stasera cena con amici alle 9 per due ore", opts);
    expect(r.date).toBe("2026-12-11");
    expect(r.startTime).toBe("21:00");
    expect(r.ambiguities).toEqual([]);
    expect(r.area).toBe("social");
  });
});

describe("times and durations", () => {
  it("reads a dalle...alle range as start and duration", () => {
    const r = parseCommitmentIt("Domani turno di lavoro dalle 14 alle 20", opts);
    expect(r.startTime).toBe("14:00");
    expect(r.endTime).toBe("20:00");
    expect(r.durationMinutes).toBe(360);
    expect(r.area).toBe("work");
    expect(r.title).toBe("Turno di lavoro");
  });

  it.each([
    ["Domani studio alle 9 e mezza per un'ora e un quarto", "09:30", 75],
    ["Domani studio alle 16.45 per 1h30", "16:45", 90],
    ["Domani allenamento a mezzogiorno per novanta minuti", "12:00", 90],
    ["Domani corsa alle 7 del mattino per 40 minuti", "07:00", 40],
  ])("%s", (input, start, minutes) => {
    const r = parseCommitmentIt(input, opts);
    expect(r.startTime).toBe(start);
    expect(r.durationMinutes).toBe(minutes);
  });

  it("flags 'alle 3' as ambiguous, assumes 15:00 and asks once", () => {
    const r = parseCommitmentIt("Domani ripetizioni alle 3 per un'ora", opts);
    expect(r.startTime).toBe("15:00");
    expect(r.ambiguities).toEqual([{ kind: "hour_am_pm", hour: 3, assumed: 15 }]);
    expect(r.clarificationQuestion).toBe("Intendi le 15:00 (pomeriggio) o le 03:00 (mattina)?");
  });
});

describe("missing information: one focused question (§4.1 step 6)", () => {
  it("asks for the day first", () => {
    const r = parseCommitmentIt("Ripetizioni alle 15 per un'ora", opts);
    expect(r.missing).toEqual(["date"]);
    expect(r.clarificationQuestion).toBe("Per quale giorno?");
    expect(r.startAt).toBeNull();
  });

  it("asks for the time when only the day is known", () => {
    const r = parseCommitmentIt("Domani ripetizioni", opts);
    expect(r.missing).toEqual(["start_time", "duration"]);
    expect(r.clarificationQuestion).toBe("A che ora inizia?");
  });

  it("asks for the duration last", () => {
    const r = parseCommitmentIt("Domani dentista alle 10", opts);
    expect(r.clarificationQuestion).toBe("Quanto dura?");
    expect(r.confirmationText).toBe("Domani, sabato 12 dicembre: dentista alle 10:00.");
  });
});

describe("daylight saving (CAL-004)", () => {
  const march = { now: new Date("2026-03-27T10:00:00Z"), timeZone: "Europe/Rome" };

  it("uses UTC+2 after the spring change", () => {
    const r = parseCommitmentIt("Il 30 marzo esame alle 9 per 2 ore", march);
    expect(r.startAt).toBe("2026-03-30T07:00:00.000Z");
  });

  it("flags a wall-clock time that does not exist (02:30 on 29 March)", () => {
    const r = parseCommitmentIt("Il 29 marzo backup alle 2:30 di notte per 30 minuti", march);
    expect(r.ambiguities.some((a) => a.kind === "nonexistent_local_time")).toBe(true);
    expect(r.needsClarification).toBe(true);
  });
});

describe("interpret(): deterministic first, Claude only as a validated fallback", () => {
  const stub = (output: unknown): LlmExtractor & { calls: number } => ({
    calls: 0,
    async extract() {
      this.calls++;
      return output;
    },
  });

  it("does not call the model when the parser understands everything", async () => {
    const llm = stub(null);
    const r = await interpret("Domani ho ripetizioni alle 15:30 per un'ora e mezza.", opts, llm);
    expect(llm.calls).toBe(0);
    expect(r.source).toBe("deterministic");
  });

  it("lets the model fill only missing fields, never override parsed ones", async () => {
    const llm = stub({
      title: "Altro",
      area: "work",
      date: "2026-12-20",
      startTime: "08:00",
      endTime: null,
      durationMinutes: 60,
    });
    const r = await interpret("Domani dentista alle 10", opts, llm);
    expect(llm.calls).toBe(1);
    expect(r.source).toBe("deterministic+llm");
    expect(r.commitment.title).toBe("Dentista");
    expect(r.commitment.date).toBe("2026-12-12");
    expect(r.commitment.startTime).toBe("10:00");
    expect(r.commitment.durationMinutes).toBe(60);
    expect(r.commitment.needsClarification).toBe(false);
  });

  it("discards model output that fails the schema", async () => {
    const r = await interpret("Domani dentista alle 10", opts, stub({ date: "domani", area: "x" }));
    expect(r.source).toBe("deterministic");
    expect(r.llmError).toBe("invalid_llm_output");
    expect(r.commitment.missing).toEqual(["duration"]);
  });

  it("keeps working when the model is unavailable", async () => {
    const failing: LlmExtractor = {
      async extract() {
        throw new Error("network down");
      },
    };
    const r = await interpret("Domani dentista alle 10", opts, failing);
    expect(r.commitment.clarificationQuestion).toBe("Quanto dura?");
    expect(r.llmError).toContain("network down");
  });
});
