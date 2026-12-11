import { transitionTask, type TaskStatus, type VerificationStatus } from "@operator/shared-types";
import { supabase } from "./supabase";
import { dayBoundsUtc } from "./day";

export const TIME_ZONE = "Europe/Rome";

export interface Commitment {
  id: string;
  title: string;
  commitment_type: string;
  start_at: string;
  end_at: string;
  status: string;
}

export interface Task {
  id: string;
  title: string;
  area: string;
  status: TaskStatus;
  verification_status: VerificationStatus;
  scheduled_start_at: string | null;
}

/** Proposal returned by the agent-interpret Edge Function (never saved by it). */
export interface ParsedCommitment {
  title: string | null;
  area: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  startAt: string | null;
  endAt: string | null;
  timezone: string;
  missing: string[];
  needsClarification: boolean;
  clarificationQuestion: string | null;
  confirmationText: string | null;
}

export async function loadToday(now = new Date()) {
  const { start, end } = dayBoundsUtc(now, TIME_ZONE);
  const [commitments, tasks] = await Promise.all([
    supabase
      .from("commitments")
      .select("id,title,commitment_type,start_at,end_at,status")
      .gte("start_at", start.toISOString())
      .lt("start_at", end.toISOString())
      .neq("status", "cancelled")
      .order("start_at"),
    supabase
      .from("tasks")
      .select("id,title,area,status,verification_status,scheduled_start_at")
      .in("status", ["planned", "in_progress", "completed_claimed"])
      .or(`scheduled_start_at.is.null,and(scheduled_start_at.gte.${start.toISOString()},scheduled_start_at.lt.${end.toISOString()})`)
      .order("created_at"),
  ]);
  if (commitments.error) throw commitments.error;
  if (tasks.error) throw tasks.error;
  return { commitments: commitments.data as Commitment[], tasks: tasks.data as Task[] };
}

export async function interpret(text: string): Promise<ParsedCommitment> {
  const { data, error } = await supabase.functions.invoke("agent-interpret", {
    body: { text, timezone: TIME_ZONE },
  });
  if (error) throw error;
  return (data as { commitment: ParsedCommitment }).commitment;
}

/** Saves only a complete, user-confirmed proposal (spec §4.1 steps 7-8). */
export async function saveCommitment(p: ParsedCommitment): Promise<void> {
  if (!p.title || !p.startAt || !p.endAt || p.needsClarification) {
    throw new Error("Impegno incompleto: rispondi prima alla domanda.");
  }
  const { error } = await supabase.from("commitments").insert({
    title: p.title,
    commitment_type: p.area,
    start_at: p.startAt,
    end_at: p.endAt,
    timezone: p.timezone,
    source: "text",
  });
  if (error) throw error;
}

export async function addTask(title: string): Promise<void> {
  const { error } = await supabase.from("tasks").insert({ title: title.trim() });
  if (error) throw error;
}

/** Validates the transition locally before writing; the DB check constraint is the backstop. */
export async function moveTask(task: Task, to: TaskStatus): Promise<void> {
  transitionTask(task.status, to);
  const { error } = await supabase.from("tasks").update({ status: to }).eq("id", task.id);
  if (error) throw error;
}
