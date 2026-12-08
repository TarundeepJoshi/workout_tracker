import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { AppDatabase } from "@/db";
import { bootstrapDatabaseInstance } from "@/db/bootstrap";
import {
  createPlan,
  getPlanDetail,
  updatePlanWithNewVersion,
} from "@/services/plans.service";
import {
  abandonWorkoutSession,
  completeWorkoutSession,
  getSessionDetail,
  startWorkoutSession,
  updateWorkoutSet,
} from "@/services/sessions.service";
import { listWorkoutHistory } from "@/services/history.service";
import { getAnalyticsData } from "@/services/analytics.service";
import { getUserPersonalRecords } from "@/services/records.service";

async function createIsolatedTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as AppDatabase;
  await bootstrapDatabaseInstance(
    db,
    async (sqlStr) => {
      await client.exec(sqlStr);
    },
    { skipDemoUser: true }
  );
  return db;
}

describe("end-to-end workout plan, versioning, session snapshot, and analytics integration", () => {
  it("preserves historical sessions across plan version updates and recalculates PRs on edit", async () => {
    const db = await createIsolatedTestDb();

    // 1. Create a fresh user
    const [user] = await db
      .insert(schema.users)
      .values({
        name: "Test Lifter",
        email: "lifter@test.local",
        passwordHash: "hash",
      })
      .returning();

    await db.insert(schema.userProfiles).values({
      userId: user.id,
      preferredUnits: "kg",
      timezone: "UTC",
      bodyweightLoadMode: "added_load",
    });

    const exercises = await db.select().from(schema.exercises);
    const bench = exercises.find((e) => e.name === "Bench Press")!;
    const squat = exercises.find((e) => e.name === "Squat")!;
    expect(bench).toBeTruthy();
    expect(squat).toBeTruthy();

    // 2. Create custom plan
    const createdPlan = await createPlan(db, user.id, {
      name: "Custom Push/Lower",
      description: "Test split",
      goal: "strength_and_size",
      experienceLevel: "intermediate",
      scheduleType: "weekly",
      status: "active",
      days: [
        {
          dayName: "Upper A",
          sequenceOrder: 1,
          dayType: "training",
          description: "Bench focus",
          exercises: [
            {
              exerciseId: bench.id,
              sequenceOrder: 1,
              plannedSets: 4,
              minReps: 3,
              maxReps: 5,
              restSeconds: 180,
              tempo: "",
              notes: "",
            },
          ],
        },
        {
          dayName: "Lower A",
          sequenceOrder: 2,
          dayType: "training",
          description: "Squat focus",
          exercises: [
            {
              exerciseId: squat.id,
              sequenceOrder: 1,
              plannedSets: 3,
              minReps: 5,
              maxReps: 5,
              restSeconds: 180,
              tempo: "",
              notes: "",
            },
          ],
        },
      ],
    });

    expect(createdPlan.currentVersion?.versionNumber).toBe(1);
    const upperDay = createdPlan.days[0];

    // 3. Start session with clientKey idempotency
    const sess1 = await startWorkoutSession(db, user.id, {
      planId: createdPlan.id,
      planDayId: upperDay.id,
      clientKey: "idemp-1",
    });
    const sess1Dup = await startWorkoutSession(db, user.id, {
      planId: createdPlan.id,
      planDayId: upperDay.id,
      clientKey: "idemp-1",
    });
    expect(sess1Dup.id).toBe(sess1.id);

    // Ensure sets start empty (never pre-filled)
    expect(sess1.exercises[0].sets.length).toBe(4);
    expect(sess1.exercises[0].sets[0].weightKg).toBeNull();
    expect(sess1.exercises[0].sets[0].completed).toBe(false);

    // 4. Record sets: 50kg x 5, 50kg x 5, 50kg x 4, 50kg x 3 -> 850 kg total
    const repsList = [5, 5, 4, 3];
    for (let i = 0; i < 4; i++) {
      await updateWorkoutSet(db, user.id, sess1.exercises[0].sets[i].id, {
        weightKg: 50,
        reps: repsList[i],
        completed: true,
      });
    }

    const completed = await completeWorkoutSession(db, user.id, sess1.id, "Great first session");
    expect(completed.session.status).toBe("completed");
    expect(completed.session.totalVolumeKg).toBe(850);
    expect(completed.newPersonalRecords.length).toBeGreaterThan(0);

    // 5. Modify plan (Bench Press 4 sets -> 5 sets) => creates v2
    const updatedPlan = await updatePlanWithNewVersion(db, user.id, createdPlan.id, {
      name: "Custom Push/Lower",
      description: "Test split",
      goal: "strength_and_size",
      experienceLevel: "intermediate",
      scheduleType: "weekly",
      status: "active",
      changeSummary: "Increased Bench Press from 4 to 5 sets",
      days: [
        {
          dayName: "Upper A",
          sequenceOrder: 1,
          dayType: "training",
          description: "Bench focus",
          exercises: [
            {
              exerciseId: bench.id,
              sequenceOrder: 1,
              plannedSets: 5,
              minReps: 3,
              maxReps: 5,
              restSeconds: 180,
              tempo: "",
              notes: "",
            },
          ],
        },
        {
          dayName: "Lower A",
          sequenceOrder: 2,
          dayType: "training",
          description: "Squat focus",
          exercises: [
            {
              exerciseId: squat.id,
              sequenceOrder: 1,
              plannedSets: 3,
              minReps: 5,
              maxReps: 5,
              restSeconds: 180,
              tempo: "",
              notes: "",
            },
          ],
        },
      ],
    });

    expect(updatedPlan.versions.length).toBe(2);
    expect(updatedPlan.currentVersion?.versionNumber).toBe(2);

    // 6. Confirm historical session remains pinned to v1 with 4 sets!
    const historicalDetail = await getSessionDetail(db, user.id, sess1.id);
    expect(historicalDetail.planVersionNumber).toBe(1);
    expect(historicalDetail.exercises[0].plannedSetsSnapshot).toBe(4);
    expect(historicalDetail.exercises[0].sets.length).toBe(4);

    // 7. Start an abandoned workout and ensure it is excluded from analytics
    const abandonedSess = await startWorkoutSession(db, user.id, {
      planId: createdPlan.id,
      planDayId: updatedPlan.days[0].id,
    });
    expect(abandonedSess.exercises[0].plannedSetsSnapshot).toBe(5); // New session uses v2!
    await updateWorkoutSet(db, user.id, abandonedSess.exercises[0].sets[0].id, {
      weightKg: 200,
      reps: 10,
      completed: true,
    });
    await abandonWorkoutSession(db, user.id, abandonedSess.id);

    const analytics = await getAnalyticsData(db, user.id, { timeframe: "weekly" });
    expect(analytics.summary.totalWorkouts).toBe(1);
    expect(analytics.summary.totalVolumeKg).toBe(850);

    // 8. Edit historical set (50kg -> 60kg on set 1) and verify PR recalculates
    await updateWorkoutSet(db, user.id, sess1.exercises[0].sets[0].id, {
      weightKg: 60,
      reps: 5,
      completed: true,
    });
    const prsAfterEdit = await getUserPersonalRecords(db, user.id);
    const heaviest = prsAfterEdit.find(
      (p) => p.exerciseId === bench.id && p.recordType === "heaviest_weight"
    );
    expect(heaviest?.value).toBe(60);

    const history = await listWorkoutHistory(db, user.id, { status: "completed" });
    expect(history.length).toBe(1);
    expect(history[0].totalVolumeKg).toBe(900); // 300 + 250 + 200 + 150

    // 9. Verify ownership isolation: another user cannot access this user's plan or session
    const [otherUser] = await db
      .insert(schema.users)
      .values({
        name: "Other User",
        email: "other@test.local",
        passwordHash: "hash",
      })
      .returning();

    await expect(getPlanDetail(db, otherUser.id, createdPlan.id)).rejects.toThrow();
    await expect(getSessionDetail(db, otherUser.id, sess1.id)).rejects.toThrow();
    const otherPlans = await db
      .select()
      .from(schema.workoutPlans)
      .where(eq(schema.workoutPlans.userId, otherUser.id));
    expect(otherPlans.length).toBe(0);
  }, 20000);
});
