import { describe, expect, it } from "vitest";
import {
  InvalidTransitionError,
  TASK_STATUSES,
  VERIFICATION_STATUSES,
  canTransitionVerification,
  statusLabelIt,
  transitionTask,
  transitionVerification,
} from "../src/index.js";

describe("task transitions (TASK-005)", () => {
  it("allows the normal flow planned -> in_progress -> completed_claimed", () => {
    expect(transitionTask(transitionTask("planned", "in_progress"), "completed_claimed")).toBe(
      "completed_claimed",
    );
  });

  it("rejects jumping from cancelled straight to completed", () => {
    expect(() => transitionTask("cancelled", "completed_claimed")).toThrow(InvalidTransitionError);
  });

  it("can reopen a completed task", () => {
    expect(transitionTask("completed_claimed", "in_progress")).toBe("in_progress");
  });
});

describe("verification transitions (VERIFY-006, VERIFY-007)", () => {
  it("follows request -> evidence -> review -> outcome", () => {
    let s = transitionVerification("not_requested", "pending");
    s = transitionVerification(s, "evidence_received");
    s = transitionVerification(s, "in_progress");
    expect(transitionVerification(s, "verified")).toBe("verified");
  });

  it("lets every outcome be disputed or reopened with more evidence", () => {
    for (const o of ["verified", "partially_verified", "not_verified", "insufficient_evidence"] as const) {
      expect(canTransitionVerification(o, "disputed")).toBe(true);
      expect(canTransitionVerification(o, "evidence_received")).toBe(true);
    }
  });

  it("cannot reach an outcome without a review step", () => {
    expect(() => transitionVerification("pending", "verified")).toThrow(InvalidTransitionError);
    expect(() => transitionVerification("not_requested", "verified")).toThrow(InvalidTransitionError);
  });
});

describe("Italian labels (spec §16.2)", () => {
  it("keeps claimed completion distinct from verification", () => {
    expect(statusLabelIt("completed_claimed", "pending")).toBe("Completato (dichiarato)");
    expect(statusLabelIt("completed_claimed", "verified")).toBe("Verificato");
    expect(statusLabelIt("completed_claimed", "not_verified")).toBe("Non verificato");
  });

  it("never labels anything as failed", () => {
    for (const t of TASK_STATUSES) {
      for (const v of VERIFICATION_STATUSES) {
        expect(statusLabelIt(t, v).toLowerCase()).not.toContain("fallit");
      }
    }
  });
});
