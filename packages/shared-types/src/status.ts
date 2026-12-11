/**
 * Task state and verification state are deliberately separate (TASK-005, VERIFY-007).
 * A task can be "completed (claimed)" and still "not verified": that means the
 * evidence is missing or inadequate, NOT that the task was not done (spec §1.4).
 *
 * Transitions are deterministic and must never be decided by an LLM (spec §3.2).
 */

export const TASK_STATUSES = [
  "planned",
  "in_progress",
  "completed_claimed",
  "cancelled",
  "postponed",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "not_requested",
  "pending",
  "evidence_received",
  "in_progress",
  "verified",
  "partially_verified",
  "not_verified",
  "insufficient_evidence",
  "waived",
  "disputed",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  planned: ["in_progress", "completed_claimed", "cancelled", "postponed"],
  in_progress: ["completed_claimed", "postponed", "cancelled"],
  completed_claimed: ["in_progress"], // reopen
  postponed: ["planned", "cancelled"],
  cancelled: ["planned"], // restore
};

/** Outcomes a reviewer (human or automated) can reach. */
const OUTCOMES = [
  "verified",
  "partially_verified",
  "not_verified",
  "insufficient_evidence",
] as const satisfies readonly VerificationStatus[];

const VERIFICATION_TRANSITIONS: Record<VerificationStatus, readonly VerificationStatus[]> = {
  not_requested: ["pending", "waived"],
  pending: ["evidence_received", "insufficient_evidence", "waived"],
  evidence_received: ["in_progress", "pending"],
  in_progress: [...OUTCOMES],
  // Any outcome can be disputed or reopened with more evidence (VERIFY-006).
  verified: ["disputed", "evidence_received"],
  partially_verified: ["disputed", "evidence_received"],
  not_verified: ["disputed", "evidence_received"],
  insufficient_evidence: ["disputed", "evidence_received"],
  disputed: ["in_progress", ...OUTCOMES, "waived"],
  waived: ["pending"],
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly kind: "task" | "verification",
    readonly from: string,
    readonly to: string,
  ) {
    super(`Invalid ${kind} transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export function transitionTask(from: TaskStatus, to: TaskStatus): TaskStatus {
  if (!canTransitionTask(from, to)) throw new InvalidTransitionError("task", from, to);
  return to;
}

export function canTransitionVerification(
  from: VerificationStatus,
  to: VerificationStatus,
): boolean {
  return VERIFICATION_TRANSITIONS[from].includes(to);
}

export function transitionVerification(
  from: VerificationStatus,
  to: VerificationStatus,
): VerificationStatus {
  if (!canTransitionVerification(from, to)) {
    throw new InvalidTransitionError("verification", from, to);
  }
  return to;
}

/**
 * Italian display label (spec §16.2). Verification outcomes take precedence over
 * "Completato (dichiarato)" only when the task is claimed complete. Never returns
 * "fallito": an unverified task is not a failed task.
 */
export function statusLabelIt(task: TaskStatus, verification: VerificationStatus): string {
  switch (task) {
    case "planned":
      return "Pianificato";
    case "in_progress":
      return "In corso";
    case "cancelled":
      return "Annullato";
    case "postponed":
      return "Rinviato";
    case "completed_claimed":
      switch (verification) {
        case "verified":
          return "Verificato";
        case "partially_verified":
          return "Parzialmente verificato";
        case "not_verified":
          return "Non verificato";
        case "insufficient_evidence":
          return "Prova insufficiente";
        default:
          return "Completato (dichiarato)";
      }
  }
}
