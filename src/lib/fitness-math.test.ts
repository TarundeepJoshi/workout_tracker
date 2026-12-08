import { describe, expect, it } from "vitest";
import {
  calculateEstimated1RM,
  calculateSetVolume,
  computePersonalRecords,
  toDisplayWeight,
  toKg,
} from "./fitness-math";

describe("fitness-math unit tests", () => {
  it("calculates working set volume accurately and excludes warmups/incomplete sets", () => {
    expect(
      calculateSetVolume({
        weightKg: 50,
        reps: 5,
        completed: true,
        isWarmup: false,
      })
    ).toBe(250);

    expect(
      calculateSetVolume({
        weightKg: 50,
        reps: 5,
        completed: false,
        isWarmup: false,
      })
    ).toBe(0);

    expect(
      calculateSetVolume({
        weightKg: 40,
        reps: 8,
        completed: true,
        isWarmup: true,
      })
    ).toBe(0);
  });

  it("applies configured bodyweight load models transparently", () => {
    expect(
      calculateSetVolume({
        weightKg: 0,
        reps: 10,
        completed: true,
        isWarmup: false,
        equipment: "bodyweight",
        userWeightKg: 80,
        bodyweightLoadMode: "added_load",
      })
    ).toBe(0);

    expect(
      calculateSetVolume({
        weightKg: 10,
        reps: 8,
        completed: true,
        isWarmup: false,
        equipment: "bodyweight",
        userWeightKg: 80,
        bodyweightLoadMode: "added_load",
      })
    ).toBe(80);

    expect(
      calculateSetVolume({
        weightKg: 0,
        reps: 10,
        completed: true,
        isWarmup: false,
        equipment: "bodyweight",
        userWeightKg: 80,
        bodyweightLoadMode: "bodyweight_only",
      })
    ).toBe(800);

    expect(
      calculateSetVolume({
        weightKg: 0,
        reps: 10,
        completed: true,
        isWarmup: false,
        equipment: "bodyweight",
        userWeightKg: 100,
        bodyweightLoadMode: "estimated_effective",
      })
    ).toBe(680);
  });

  it("computes Epley estimated 1RM within valid rep ranges (1-15) and returns null outside", () => {
    expect(calculateEstimated1RM(60, 5)).toBe(70);
    expect(calculateEstimated1RM(100, 1)).toBe(100);
    expect(calculateEstimated1RM(100, 0)).toBeNull();
    expect(calculateEstimated1RM(50, 20)).toBeNull();
  });

  it("converts kg <-> lb consistently", () => {
    const lb = toDisplayWeight(100, "lb");
    expect(lb).toBeCloseTo(220.5, 1);
    expect(toKg(lb, "lb")).toBeCloseTo(100, 0);
  });

  it("computes deterministic PRs ignoring warmup and incomplete sets", () => {
    const d1 = new Date("2026-11-01T12:00:00Z");
    const d2 = new Date("2026-11-08T12:00:00Z");

    const prs = computePersonalRecords([
      {
        id: "s1",
        exerciseId: "ex-bench",
        sessionId: "sess-1",
        achievedAt: d1,
        weightKg: 50,
        reps: 5,
        completed: true,
        isWarmup: false,
      },
      {
        id: "s2",
        exerciseId: "ex-bench",
        sessionId: "sess-1",
        achievedAt: d1,
        weightKg: 50,
        reps: 5,
        completed: true,
        isWarmup: false,
      },
      {
        id: "s3-incomplete",
        exerciseId: "ex-bench",
        sessionId: "sess-2",
        achievedAt: d2,
        weightKg: 120,
        reps: 5,
        completed: false,
        isWarmup: false,
      },
      {
        id: "s4-warmup",
        exerciseId: "ex-bench",
        sessionId: "sess-2",
        achievedAt: d2,
        weightKg: 80,
        reps: 10,
        completed: true,
        isWarmup: true,
      },
      {
        id: "s5",
        exerciseId: "ex-bench",
        sessionId: "sess-2",
        achievedAt: d2,
        weightKg: 60,
        reps: 5,
        completed: true,
        isWarmup: false,
      },
    ]);

    const byType = new Map(prs.map((p) => [p.recordType, p.value]));
    expect(byType.get("heaviest_weight")).toBe(60);
    expect(byType.get("best_e1rm")).toBe(70);
    expect(byType.get("best_set_volume")).toBe(300);
    expect(byType.get("best_session_volume")).toBe(500); // sess-1 had 250 + 250 = 500
  });
});
