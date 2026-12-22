import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const userProfiles = pgTable("user_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  weightKg: numeric("weight_kg", { precision: 6, scale: 2 }),
  heightCm: numeric("height_cm", { precision: 6, scale: 2 }),
  experienceLevel: varchar("experience_level", { length: 40 }).default("intermediate").notNull(),
  preferredUnits: varchar("preferred_units", { length: 10 }).default("kg").notNull(),
  timezone: varchar("timezone", { length: 64 }).default("UTC").notNull(),
  bodyweightLoadMode: varchar("bodyweight_load_mode", { length: 32 }).default("added_load").notNull(),
  defaultRestSeconds: integer("default_rest_seconds").default(120).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 255 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("refresh_tokens_user_idx").on(t.userId)]
);

export const workoutPlans = pgTable(
  "workout_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description").default("").notNull(),
    goal: varchar("goal", { length: 60 }).default("strength_and_size").notNull(),
    experienceLevel: varchar("experience_level", { length: 40 }).default("intermediate").notNull(),
    scheduleType: varchar("schedule_type", { length: 30 }).default("weekly").notNull(),
    status: varchar("status", { length: 30 }).default("draft").notNull(),
    currentVersionId: uuid("current_version_id"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("workout_plans_user_idx").on(t.userId)]
);

export const workoutPlanVersions = pgTable(
  "workout_plan_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => workoutPlans.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    changeSummary: text("change_summary").default("Initial version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("plan_version_num_idx").on(t.planId, t.versionNumber),
    index("plan_versions_plan_idx").on(t.planId),
  ]
);

export const planDays = pgTable(
  "plan_days",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planVersionId: uuid("plan_version_id")
      .notNull()
      .references(() => workoutPlanVersions.id, { onDelete: "cascade" }),
    dayName: varchar("day_name", { length: 120 }).notNull(),
    sequenceOrder: integer("sequence_order").notNull(),
    dayType: varchar("day_type", { length: 24 }).default("training").notNull(), // 'training' | 'rest'
    description: text("description").default("").notNull(),
    estimatedMinutes: integer("estimated_minutes"),
  },
  (t) => [index("plan_days_version_idx").on(t.planVersionId)]
);

export const muscleGroups = pgTable("muscle_groups", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  parentGroupId: uuid("parent_group_id"),
});

export const exercises = pgTable(
  "exercises",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description").default("").notNull(),
    equipment: varchar("equipment", { length: 60 }).default("barbell").notNull(),
    movementPattern: varchar("movement_pattern", { length: 60 }).default("compound").notNull(),
    category: varchar("category", { length: 60 }).default("strength").notNull(),
    instructions: text("instructions").default("").notNull(),
    imageUrl: varchar("image_url", { length: 500 }),
    isCustom: boolean("is_custom").default(false).notNull(),
    isFavorite: boolean("is_favorite").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("exercises_owner_idx").on(t.ownerUserId)]
);

export const exerciseMuscles = pgTable(
  "exercise_muscles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    muscleGroupId: uuid("muscle_group_id")
      .notNull()
      .references(() => muscleGroups.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 20 }).default("primary").notNull(), // 'primary' | 'secondary'
    headFocus: varchar("head_focus", { length: 120 }).default("").notNull(),
  },
  (t) => [index("exercise_muscles_ex_idx").on(t.exerciseId)]
);

export const planExercises = pgTable(
  "plan_exercises",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planDayId: uuid("plan_day_id")
      .notNull()
      .references(() => planDays.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "restrict" }),
    sequenceOrder: integer("sequence_order").notNull(),
    plannedSets: integer("planned_sets").default(3).notNull(),
    minReps: integer("min_reps").default(8).notNull(),
    maxReps: integer("max_reps").default(12).notNull(),
    targetWeight: numeric("target_weight", { precision: 7, scale: 2 }),
    restSeconds: integer("rest_seconds").default(120),
    tempo: varchar("tempo", { length: 30 }).default("").notNull(),
    notes: text("notes").default("").notNull(),
  },
  (t) => [index("plan_exercises_day_idx").on(t.planDayId)]
);

export const planExerciseSets = pgTable(
  "plan_exercise_sets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planExerciseId: uuid("plan_exercise_id")
      .notNull()
      .references(() => planExercises.id, { onDelete: "cascade" }),
    setOrder: integer("set_order").notNull(),
    targetReps: integer("target_reps").notNull(),
    targetWeight: numeric("target_weight", { precision: 7, scale: 2 }),
    targetRir: numeric("target_rir", { precision: 4, scale: 1 }),
    isWarmup: boolean("is_warmup").default(false).notNull(),
    setType: varchar("set_type", { length: 24 }).default("working").notNull(),
  },
  (t) => [index("plan_ex_sets_pe_idx").on(t.planExerciseId)]
);

export const workoutSessions = pgTable(
  "workout_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => workoutPlans.id, { onDelete: "set null" }),
    planVersionId: uuid("plan_version_id").references(() => workoutPlanVersions.id, {
      onDelete: "set null",
    }),
    planDayId: uuid("plan_day_id").references(() => planDays.id, { onDelete: "set null" }),
    sessionName: varchar("session_name", { length: 160 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    status: varchar("status", { length: 24 }).default("in_progress").notNull(), // 'in_progress' | 'completed' | 'abandoned'
    notes: text("notes").default("").notNull(),
    clientKey: varchar("client_key", { length: 120 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("workout_sessions_user_idx").on(t.userId),
    index("workout_sessions_started_idx").on(t.startedAt),
    uniqueIndex("workout_sessions_client_key_idx").on(t.userId, t.clientKey),
  ]
);

export const sessionExercises = pgTable(
  "session_exercises",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    sourcePlanExerciseId: uuid("source_plan_exercise_id"),
    exerciseId: uuid("exercise_id").references(() => exercises.id, { onDelete: "set null" }),
    exerciseNameSnapshot: varchar("exercise_name_snapshot", { length: 160 }).notNull(),
    sequenceOrder: integer("sequence_order").notNull(),
    plannedSetsSnapshot: integer("planned_sets_snapshot").default(3).notNull(),
    minRepsSnapshot: integer("min_reps_snapshot").default(8).notNull(),
    maxRepsSnapshot: integer("max_reps_snapshot").default(12).notNull(),
    restSecondsSnapshot: integer("rest_seconds_snapshot").default(120),
    status: varchar("status", { length: 24 }).default("pending").notNull(), // 'pending' | 'in_progress' | 'completed' | 'skipped'
    notes: text("notes").default("").notNull(),
  },
  (t) => [index("session_exercises_sess_idx").on(t.sessionId)]
);

export const workoutSets = pgTable(
  "workout_sets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionExerciseId: uuid("session_exercise_id")
      .notNull()
      .references(() => sessionExercises.id, { onDelete: "cascade" }),
    setNumber: integer("set_number").notNull(),
    weightKg: numeric("weight_kg", { precision: 7, scale: 2 }),
    reps: integer("reps"),
    rir: numeric("rir", { precision: 4, scale: 1 }),
    rpe: numeric("rpe", { precision: 4, scale: 1 }),
    restSeconds: integer("rest_seconds"),
    isWarmup: boolean("is_warmup").default(false).notNull(),
    completed: boolean("completed").default(false).notNull(),
    clientKey: varchar("client_key", { length: 120 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("workout_sets_se_idx").on(t.sessionExerciseId),
    uniqueIndex("workout_sets_client_key_idx").on(t.sessionExerciseId, t.clientKey),
  ]
);

export const bodyMeasurements = pgTable(
  "body_measurements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    measurementType: varchar("measurement_type", { length: 40 }).notNull(),
    value: numeric("value", { precision: 7, scale: 2 }).notNull(),
    unit: varchar("unit", { length: 16 }).notNull(),
    notes: text("notes").default("").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("body_measurements_user_idx").on(t.userId)]
);

export const personalRecords = pgTable(
  "personal_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    recordType: varchar("record_type", { length: 40 }).notNull(), // 'heaviest_weight' | 'best_e1rm' | 'best_reps_at_weight' | 'best_set_volume' | 'best_session_volume'
    value: numeric("value", { precision: 10, scale: 2 }).notNull(),
    contextValue: varchar("context_value", { length: 120 }).default("").notNull(),
    achievedAt: timestamp("achieved_at", { withTimezone: true }).notNull(),
    sourceSetId: uuid("source_set_id"),
    sessionId: uuid("session_id"),
  },
  (t) => [
    uniqueIndex("pr_unique_idx").on(t.userId, t.exerciseId, t.recordType),
    index("pr_user_idx").on(t.userId),
  ]
);
