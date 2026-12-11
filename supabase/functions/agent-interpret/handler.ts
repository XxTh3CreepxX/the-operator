/**
 * POST /functions/v1/agent-interpret  (spec §11: /api/v1/agent/interpret)
 *
 * Body: { "text": "Domani ho ripetizioni alle 15:30 per un'ora e mezza", "timezone"?: "Europe/Rome" }
 * Returns the parsed commitment proposal. Nothing is saved: the client shows the
 * confirmation and saves only after the user approves (spec §4.1).
 *
 * Deterministic only: no LLM call, no paid API (free-tier phase).
 */
import { parseCommitmentIt } from "./_shared/parse-it.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

/** The gateway already verified the JWT signature; here we only require a signed-in user. */
function roleFromJwt(auth: string | null): string | null {
  const token = auth?.replace(/^Bearer\s+/i, "");
  const payload = token?.split(".")[1];
  if (!payload) return null;
  try {
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof decoded.role === "string" ? decoded.role : null;
  } catch {
    return null;
  }
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function handle(req: Request, now: () => Date = () => new Date()): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (roleFromJwt(req.headers.get("authorization")) !== "authenticated") {
    return json(401, { error: "sign_in_required" });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const { text, timezone } = (body ?? {}) as { text?: unknown; timezone?: unknown };
  if (typeof text !== "string" || text.trim().length === 0 || text.length > 500) {
    return json(400, { error: "invalid_text", detail: "text: 1-500 caratteri" });
  }
  const tz = typeof timezone === "string" ? timezone : "Europe/Rome";
  if (!isValidTimeZone(tz)) return json(400, { error: "invalid_timezone" });

  const commitment = parseCommitmentIt(text, { now: now(), timeZone: tz });
  return json(200, { commitment, source: "deterministic" });
}
