/**
 * Deterministic Italian parser for short spoken/typed commitments (CAL-001, VOICE-002).
 *
 *   "Domani ho ripetizioni alle 15:30 per un'ora e mezza."
 *
 * It resolves relative dates in the user's timezone, times, durations and a title.
 * It never guesses silently: anything missing or ambiguous is reported, and the
 * caller asks ONE focused question (spec §4.1 step 6). No LLM is involved; the
 * orchestrator only falls back to Claude for what this parser cannot read.
 */
import {
  type PlainDate,
  addDays,
  compareDates,
  isValidDate,
  isoDate,
  localParts,
  pad2,
  weekdayOf,
  zonedToUtc,
} from "./time.js";

export const AREAS = [
  "study",
  "work",
  "personal_project",
  "exercise",
  "habit",
  "personal",
  "finance",
  "social",
  "other",
] as const;
export type Area = (typeof AREAS)[number];

export type MissingField = "title" | "date" | "start_time" | "duration";

export type Ambiguity =
  | { kind: "hour_am_pm"; hour: number; assumed: number }
  | { kind: "nonexistent_local_time"; time: string }
  | { kind: "end_before_start"; start: string; end: string };

export interface ParsedCommitment {
  title: string | null;
  area: Area;
  date: string | null; // YYYY-MM-DD, local
  startTime: string | null; // HH:MM, local
  endTime: string | null; // HH:MM, local
  durationMinutes: number | null;
  startAt: string | null; // ISO UTC
  endAt: string | null; // ISO UTC
  timezone: string;
  missing: MissingField[];
  ambiguities: Ambiguity[];
  /** True when a clarification question must be asked before saving. */
  needsClarification: boolean;
  clarificationQuestion: string | null;
  /** Short Italian confirmation to show or speak before saving (spec §4.1 step 7). */
  confirmationText: string | null;
}

export interface ParseOptions {
  now: Date;
  timeZone: string;
}

type Period = "morning" | "afternoon" | "evening" | "night";

const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, "un'": 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7,
  otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, quindici: 15, venti: 20, trenta: 30,
  quaranta: 40, quarantacinque: 45, cinquanta: 50, novanta: 90,
};

const WEEKDAY_WORDS: Record<string, number> = {
  domenica: 0, lunedi: 1, martedi: 2, mercoledi: 3, giovedi: 4, venerdi: 5, sabato: 6,
};
const WEEKDAY_NAMES = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

const MONTH_WORDS: Record<string, number> = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8,
  settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
};
const MONTH_NAMES = Object.keys(MONTH_WORDS);

const AREA_KEYWORDS: [Area, RegExp][] = [
  ["study", /\b(ripetizion\w*|lezion\w*|esam\w*|scuola|stud\w*|compit\w*|verific\w*|interrogazion\w*|universit\w*|corso)\b/],
  ["work", /\b(lavoro|turno|riunion\w*|meeting|cliente|ufficio|call)\b/],
  ["exercise", /\b(palestra|allenament\w*|corsa|correre|calcetto|nuoto|piscina|yoga|bici)\b/],
  ["finance", /\b(banca|bollett\w*|pagament\w*|risparmi\w*|budget)\b/],
  ["social", /\b(cena|pranzo|aperitivo|compleanno|festa|uscita|amic\w*)\b/],
  ["personal", /\b(medico|dentista|visita|barbiere|parrucchiere|spesa)\b/],
];

const NUM = "(\\d{1,3}|un'?|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|quindici|venti|trenta|quaranta|quarantacinque|cinquanta|novanta)";

function toNumber(token: string): number | null {
  if (/^\d+$/.test(token)) return Number(token);
  return NUMBER_WORDS[token] ?? null;
}

function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // lunedì -> lunedi
    .replace(/[\u2019`\u00b4]/g, "'")
    .replace(/[.!?;,]+(\s|$)/g, " ") // sentence punctuation (keeps 15.30)
    .replace(/\s+/g, " ")
    .trim();
}

interface Consumed {
  text: string;
}

/** Removes a matched span so the leftover words can become the title. */
function consume(state: Consumed, match: RegExpExecArray): void {
  state.text = state.text.slice(0, match.index) + " " + state.text.slice(match.index + match[0].length);
}

// ---------------------------------------------------------------- duration

function parseDuration(state: Consumed): number | null {
  const patterns: [RegExp, (m: RegExpExecArray) => number | null][] = [
    // 1h30, 2h, 1h 30m
    [/\b(?:per|di|durata)?\s*(\d{1,2})\s*h(?:\s*(\d{1,2})\s*m?)?\b/, (m) => Number(m[1]) * 60 + Number(m[2] ?? 0)],
    // mezz'ora
    [/\b(?:per|di)\s+(?:una\s+)?mezz'?\s*ora\b/, () => 30],
    // un'ora e mezza / due ore e un quarto / 2 ore e 15 (minuti)
    [
      new RegExp(`\\b(?:per|di)\\s+${NUM}\\s*'?\\s*or[ae](?:\\s+e\\s+(mezza|mezzo|un quarto|tre quarti|${NUM})(?:\\s+minuti)?)?\\b`),
      (m) => {
        const h = toNumber(m[1] ?? "");
        if (h === null) return null;
        const extra = m[2];
        let min = 0;
        if (extra === "mezza" || extra === "mezzo") min = 30;
        else if (extra === "un quarto") min = 15;
        else if (extra === "tre quarti") min = 45;
        else if (extra) min = toNumber(extra) ?? 0;
        return h * 60 + min;
      },
    ],
    // 45 minuti / novanta minuti / 90 min
    [new RegExp(`\\b(?:per|di)\\s+${NUM}\\s*(?:minuti|min)\\b`), (m) => toNumber(m[1] ?? "")],
  ];
  for (const [re, fn] of patterns) {
    const m = re.exec(state.text);
    if (m) {
      const minutes = fn(m);
      if (minutes !== null && minutes > 0) {
        consume(state, m);
        return minutes;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- time

interface ClockTime {
  hour: number;
  minute: number;
  explicitPeriod: boolean;
}

const PERIOD_RE = "(?:\\s+(del mattino|di mattina|della mattina|del pomeriggio|di pomeriggio|di sera|della sera|di notte))?";
const CLOCK_RE = `(\\d{1,2})(?:[:.](\\d{2})|\\s+e\\s+(mezza|mezzo|un quarto|tre quarti|\\d{1,2}))?${PERIOD_RE}`;

function periodFromWords(w: string | undefined): Period | null {
  if (!w) return null;
  if (w.includes("matt")) return "morning";
  if (w.includes("pomeriggio")) return "afternoon";
  if (w.includes("sera")) return "evening";
  if (w.includes("notte")) return "night";
  return null;
}

function buildClock(
  hourStr: string | undefined,
  minStr: string | undefined,
  extra: string | undefined,
  periodWords: string | undefined,
  contextPeriod: Period | null,
): ClockTime | null {
  let hour = Number(hourStr);
  let minute = minStr ? Number(minStr) : 0;
  if (extra === "mezza" || extra === "mezzo") minute = 30;
  else if (extra === "un quarto") minute = 15;
  else if (extra === "tre quarti") minute = 45;
  else if (extra) minute = Number(extra);
  if (hour > 23 || minute > 59) return null;
  const period = periodFromWords(periodWords) ?? contextPeriod;
  if (period && hour <= 12) {
    if ((period === "afternoon" || period === "evening") && hour < 12) hour += 12;
    if (period === "night" && hour === 12) hour = 0;
    if (period === "morning" && hour === 12) hour = 12;
  }
  return { hour, minute, explicitPeriod: period !== null };
}

function parseTimes(
  state: Consumed,
  contextPeriod: Period | null,
): { start: ClockTime | null; end: ClockTime | null } {
  const range = new RegExp(`\\bdalle\\s+(?:ore\\s+)?${CLOCK_RE}\\s+alle\\s+(?:ore\\s+)?${CLOCK_RE}\\b`).exec(state.text);
  if (range) {
    const start = buildClock(range[1], range[2], range[3], range[4], contextPeriod);
    const end = buildClock(range[5], range[6], range[7], range[8], contextPeriod ?? periodFromWords(range[4]));
    if (start && end) {
      consume(state, range);
      return { start, end };
    }
  }
  const special = /\b(?:a|alle)\s+(mezzogiorno|mezzanotte)\b/.exec(state.text);
  if (special) {
    consume(state, special);
    return { start: { hour: special[1] === "mezzogiorno" ? 12 : 0, minute: 0, explicitPeriod: true }, end: null };
  }
  const allUna = new RegExp(`\\ball'una(?:\\s+e\\s+(mezza|un quarto|tre quarti|\\d{1,2}))?${PERIOD_RE}\\b`).exec(state.text);
  if (allUna) {
    const t = buildClock("1", undefined, allUna[1], allUna[2], contextPeriod);
    if (t) {
      consume(state, allUna);
      return { start: t, end: null };
    }
  }
  const single = new RegExp(`\\b(?:alle|ore|verso le)\\s+(?:ore\\s+)?${CLOCK_RE}\\b`).exec(state.text);
  if (single) {
    const t = buildClock(single[1], single[2], single[3], single[4], contextPeriod);
    if (t) {
      consume(state, single);
      return { start: t, end: null };
    }
  }
  return { start: null, end: null };
}

// ---------------------------------------------------------------- date

function parseDate(
  state: Consumed,
  today: PlainDate,
): { date: PlainDate | null; period: Period | null } {
  // Compound words first: stasera, stamattina, domattina, stanotte
  const compounds: [RegExp, number, Period][] = [
    [/\bstasera\b/, 0, "evening"],
    [/\bstamattina\b|\bstamani\b/, 0, "morning"],
    [/\bstanotte\b/, 0, "night"],
    [/\bdomattina\b/, 1, "morning"],
  ];
  for (const [re, offset, period] of compounds) {
    const m = re.exec(state.text);
    if (m) {
      consume(state, m);
      return { date: addDays(today, offset), period };
    }
  }

  let date: PlainDate | null = null;
  const rel = /\b(oggi|domani|dopodomani)\b/.exec(state.text);
  if (rel) {
    date = addDays(today, rel[1] === "oggi" ? 0 : rel[1] === "domani" ? 1 : 2);
    consume(state, rel);
  }

  if (!date) {
    const tra = new RegExp(`\\b(?:tra|fra)\\s+${NUM}\\s+(giorni|giorno|settimane|settimana)\\b`).exec(state.text);
    if (tra) {
      const n = toNumber(tra[1] ?? "");
      if (n !== null) {
        date = addDays(today, tra[2]?.startsWith("settiman") ? n * 7 : n);
        consume(state, tra);
      }
    }
  }

  if (!date) {
    const wd = /\b(?:(?:il|la|di|questo|questa)\s+)?(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)(?:\s+(prossim[oa]))?\b/.exec(state.text);
    if (wd) {
      const target = WEEKDAY_WORDS[wd[1] ?? ""] ?? 0;
      let delta = (target - weekdayOf(today) + 7) % 7;
      if (delta === 0) delta = 7; // "lunedì" said on a Monday means next Monday
      date = addDays(today, delta);
      consume(state, wd);
    }
  }

  if (!date) {
    const named = new RegExp(`\\b(?:il\\s+|l')?(\\d{1,2})\\s+(${MONTH_NAMES.join("|")})(?:\\s+(\\d{4}))?\\b`).exec(state.text);
    const numeric = /\b(?:il\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(state.text);
    const m = named ?? numeric;
    if (m) {
      const day = Number(m[1]);
      const month = named ? (MONTH_WORDS[m[2] ?? ""] ?? 0) : Number(m[2]);
      let year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : today.year;
      let candidate = { year, month, day };
      if (!m[3] && isValidDate(candidate) && compareDates(candidate, today) < 0) {
        year += 1;
        candidate = { year, month, day };
      }
      if (isValidDate(candidate)) {
        date = candidate;
        consume(state, m);
      }
    }
  }

  // Part of day said separately: "domani pomeriggio", "domani sera"
  let period: Period | null = null;
  const p = /\b(?:di\s+|in\s+)?(mattina|pomeriggio|sera|notte)\b/.exec(state.text);
  if (p) {
    period = periodFromWords(p[1]) ?? null;
    consume(state, p);
  }
  return { date, period };
}

// ---------------------------------------------------------------- title & area

const LEADING_FILLERS = /^(?:(?:ho|avro|avrei|c'e|ci sono|devo|dovro|devo andare a|devo andare in|vado a|vado in|vado al|vado alla|metti|segna|aggiungi|ricordami|ricorda|di|che|un|una|uno|il|lo|la|i|gli|le|l')\s+)+/;
const TRAILING_FILLERS = /(?:\s+(?:di|da|a|in|per|e|il|la|le|lo|con))+$/;

function extractTitle(rest: string): string | null {
  let t = rest.replace(/\s+/g, " ").trim();
  t = t.replace(LEADING_FILLERS, "").replace(TRAILING_FILLERS, "").trim();
  if (!t) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function detectArea(text: string): Area {
  for (const [area, re] of AREA_KEYWORDS) if (re.test(text)) return area;
  return "other";
}

// ---------------------------------------------------------------- main

const fmt = (h: number, m: number): string => `${pad2(h)}:${pad2(m)}`;

export function parseCommitmentIt(input: string, opts: ParseOptions): ParsedCommitment {
  const normalized = normalize(input);
  const state: Consumed = { text: ` ${normalized} ` };
  const now = localParts(opts.now, opts.timeZone);
  const today: PlainDate = { year: now.year, month: now.month, day: now.day };

  const durationMinutes = parseDuration(state);
  const { date, period } = parseDate(state, today);
  const { start, end } = parseTimes(state, period);
  const title = extractTitle(state.text);
  const area = detectArea(normalized);

  const ambiguities: Ambiguity[] = [];
  if (start && !start.explicitPeriod && start.hour >= 1 && start.hour <= 7) {
    // "alle 3" almost always means 15:00 in everyday Italian, but we ask.
    ambiguities.push({ kind: "hour_am_pm", hour: start.hour, assumed: start.hour + 12 });
    start.hour += 12;
  }
  if (end && start && !end.explicitPeriod && end.hour < start.hour && end.hour + 12 <= 23) {
    end.hour += 12;
  }

  let duration = durationMinutes;
  let endClock = end;
  if (start && end) {
    const diff = end.hour * 60 + end.minute - (start.hour * 60 + start.minute);
    if (diff <= 0) {
      ambiguities.push({ kind: "end_before_start", start: fmt(start.hour, start.minute), end: fmt(end.hour, end.minute) });
    } else {
      duration = diff;
    }
  } else if (start && duration !== null) {
    const total = start.hour * 60 + start.minute + duration;
    endClock = { hour: Math.floor(total / 60) % 24, minute: total % 60, explicitPeriod: true };
  }

  return buildCommitment(
    {
      title,
      area,
      date: date ? isoDate(date) : null,
      startTime: start ? fmt(start.hour, start.minute) : null,
      endTime: endClock ? fmt(endClock.hour, endClock.minute) : null,
      durationMinutes: duration,
    },
    opts,
    ambiguities,
  );
}

/** Fields that either this parser or the LLM fallback can supply. */
export interface CommitmentFields {
  title: string | null;
  area: Area;
  date: string | null; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  durationMinutes: number | null;
}

/**
 * Deterministic completion step shared by the parser and the LLM fallback:
 * computes UTC instants, missing fields, the clarification question and the
 * confirmation text. The LLM never decides these.
 */
export function buildCommitment(
  fields: CommitmentFields,
  opts: ParseOptions,
  priorAmbiguities: Ambiguity[] = [],
): ParsedCommitment {
  const ambiguities = [...priorAmbiguities];
  const now = localParts(opts.now, opts.timeZone);
  const today: PlainDate = { year: now.year, month: now.month, day: now.day };
  let { endTime, durationMinutes } = fields;

  const [sh, sm] = fields.startTime ? (fields.startTime.split(":").map(Number) as [number, number]) : [NaN, NaN];
  if (fields.startTime && durationMinutes === null && endTime) {
    const [eh, em] = endTime.split(":").map(Number) as [number, number];
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (diff > 0) durationMinutes = diff;
  }
  if (fields.startTime && durationMinutes !== null && !endTime) {
    const total = sh * 60 + sm + durationMinutes;
    endTime = fmt(Math.floor(total / 60) % 24, total % 60);
  }

  let startAt: string | null = null;
  let endAt: string | null = null;
  if (fields.date && fields.startTime) {
    const [y, m, d] = fields.date.split("-").map(Number) as [number, number, number];
    const z = zonedToUtc({ year: y, month: m, day: d }, sh, sm, opts.timeZone);
    if (z.shifted) ambiguities.push({ kind: "nonexistent_local_time", time: fields.startTime });
    startAt = z.instant.toISOString();
    if (durationMinutes !== null) endAt = new Date(z.instant.getTime() + durationMinutes * 60_000).toISOString();
  }

  const missing: MissingField[] = [];
  if (!fields.title) missing.push("title");
  if (!fields.date) missing.push("date");
  if (!fields.startTime) missing.push("start_time");
  if (durationMinutes === null) missing.push("duration");

  const clarificationQuestion = buildQuestion(missing, ambiguities);
  const result: ParsedCommitment = {
    title: fields.title,
    area: fields.area,
    date: fields.date,
    startTime: fields.startTime,
    endTime,
    durationMinutes,
    startAt,
    endAt,
    timezone: opts.timeZone,
    missing,
    ambiguities,
    needsClarification: clarificationQuestion !== null,
    clarificationQuestion,
    confirmationText: null,
  };
  result.confirmationText = buildConfirmation(result, today);
  return result;
}

function buildQuestion(missing: MissingField[], ambiguities: Ambiguity[]): string | null {
  // One focused question, most blocking first.
  const amb = ambiguities[0];
  if (amb?.kind === "end_before_start") return `L'orario di fine (${amb.end}) è prima dell'inizio (${amb.start}). Puoi correggerlo?`;
  if (amb?.kind === "nonexistent_local_time") return `Le ${amb.time} non esistono quel giorno per il cambio dell'ora. A che ora vuoi spostarlo?`;
  if (missing.includes("date")) return "Per quale giorno?";
  if (missing.includes("start_time")) return "A che ora inizia?";
  if (amb?.kind === "hour_am_pm") return `Intendi le ${amb.assumed}:00 (pomeriggio) o le ${pad2(amb.hour)}:00 (mattina)?`;
  if (missing.includes("title")) return "Di che impegno si tratta?";
  if (missing.includes("duration")) return "Quanto dura?";
  return null;
}

function buildConfirmation(p: ParsedCommitment, today: PlainDate): string | null {
  if (!p.title || !p.date || !p.startTime) return null;
  const [y, m, d] = p.date.split("-").map(Number) as [number, number, number];
  const date: PlainDate = { year: y, month: m, day: d };
  const diff = Math.round(compareDates(date, today) / 86_400_000);
  const rel = diff === 0 ? "Oggi" : diff === 1 ? "Domani" : diff === 2 ? "Dopodomani" : null;
  const full = `${WEEKDAY_NAMES[weekdayOf(date)]} ${d} ${MONTH_NAMES[m - 1]}`;
  const when = rel ? `${rel}, ${full}` : full.charAt(0).toUpperCase() + full.slice(1);
  const time = p.endTime && p.durationMinutes !== null ? `dalle ${p.startTime} alle ${p.endTime}` : `alle ${p.startTime}`;
  return `${when}: ${p.title.toLowerCase()} ${time}.`;
}
