import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { getDb, runRawSql, schema, type AppDatabase } from "./index";
import { computePersonalRecords } from "@/lib/fitness-math";

const DDL_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  weight_kg NUMERIC(6,2),
  height_cm NUMERIC(6,2),
  experience_level VARCHAR(40) NOT NULL DEFAULT 'intermediate',
  preferred_units VARCHAR(10) NOT NULL DEFAULT 'kg',
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  bodyweight_load_mode VARCHAR(32) NOT NULL DEFAULT 'added_load',
  default_rest_seconds INTEGER NOT NULL DEFAULT 120,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS workout_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  goal VARCHAR(60) NOT NULL DEFAULT 'strength_and_size',
  experience_level VARCHAR(40) NOT NULL DEFAULT 'intermediate',
  schedule_type VARCHAR(30) NOT NULL DEFAULT 'weekly',
  status VARCHAR(30) NOT NULL DEFAULT 'draft',
  current_version_id UUID,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS workout_plans_user_idx ON workout_plans(user_id);

CREATE TABLE IF NOT EXISTS workout_plan_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  name VARCHAR(160) NOT NULL,
  change_summary TEXT NOT NULL DEFAULT 'Initial version',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_version_num_idx ON workout_plan_versions(plan_id, version_number);
CREATE INDEX IF NOT EXISTS plan_versions_plan_idx ON workout_plan_versions(plan_id);

CREATE TABLE IF NOT EXISTS plan_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_version_id UUID NOT NULL REFERENCES workout_plan_versions(id) ON DELETE CASCADE,
  day_name VARCHAR(120) NOT NULL,
  sequence_order INTEGER NOT NULL,
  day_type VARCHAR(24) NOT NULL DEFAULT 'training',
  description TEXT NOT NULL DEFAULT '',
  estimated_minutes INTEGER
);
CREATE INDEX IF NOT EXISTS plan_days_version_idx ON plan_days(plan_version_id);

CREATE TABLE IF NOT EXISTS muscle_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  parent_group_id UUID
);

CREATE TABLE IF NOT EXISTS exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  equipment VARCHAR(60) NOT NULL DEFAULT 'barbell',
  movement_pattern VARCHAR(60) NOT NULL DEFAULT 'compound',
  category VARCHAR(60) NOT NULL DEFAULT 'strength',
  instructions TEXT NOT NULL DEFAULT '',
  image_url VARCHAR(500),
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);
CREATE INDEX IF NOT EXISTS exercises_owner_idx ON exercises(owner_user_id);

CREATE TABLE IF NOT EXISTS exercise_muscles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  muscle_group_id UUID NOT NULL REFERENCES muscle_groups(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'primary',
  head_focus VARCHAR(120) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS exercise_muscles_ex_idx ON exercise_muscles(exercise_id);

CREATE TABLE IF NOT EXISTS plan_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_day_id UUID NOT NULL REFERENCES plan_days(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  sequence_order INTEGER NOT NULL,
  planned_sets INTEGER NOT NULL DEFAULT 3,
  min_reps INTEGER NOT NULL DEFAULT 8,
  max_reps INTEGER NOT NULL DEFAULT 12,
  target_weight NUMERIC(7,2),
  rest_seconds INTEGER DEFAULT 120,
  tempo VARCHAR(30) NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS plan_exercises_day_idx ON plan_exercises(plan_day_id);

CREATE TABLE IF NOT EXISTS plan_exercise_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_exercise_id UUID NOT NULL REFERENCES plan_exercises(id) ON DELETE CASCADE,
  set_order INTEGER NOT NULL,
  target_reps INTEGER NOT NULL,
  target_weight NUMERIC(7,2),
  target_rir NUMERIC(4,1),
  is_warmup BOOLEAN NOT NULL DEFAULT FALSE,
  set_type VARCHAR(24) NOT NULL DEFAULT 'working'
);
CREATE INDEX IF NOT EXISTS plan_ex_sets_pe_idx ON plan_exercise_sets(plan_exercise_id);

CREATE TABLE IF NOT EXISTS workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES workout_plans(id) ON DELETE SET NULL,
  plan_version_id UUID REFERENCES workout_plan_versions(id) ON DELETE SET NULL,
  plan_day_id UUID REFERENCES plan_days(id) ON DELETE SET NULL,
  session_name VARCHAR(160) NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status VARCHAR(24) NOT NULL DEFAULT 'in_progress',
  notes TEXT NOT NULL DEFAULT '',
  client_key VARCHAR(120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS workout_sessions_user_idx ON workout_sessions(user_id);
CREATE INDEX IF NOT EXISTS workout_sessions_started_idx ON workout_sessions(started_at);
CREATE UNIQUE INDEX IF NOT EXISTS workout_sessions_client_key_idx ON workout_sessions(user_id, client_key);

CREATE TABLE IF NOT EXISTS session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  source_plan_exercise_id UUID,
  exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL,
  exercise_name_snapshot VARCHAR(160) NOT NULL,
  sequence_order INTEGER NOT NULL,
  planned_sets_snapshot INTEGER NOT NULL DEFAULT 3,
  min_reps_snapshot INTEGER NOT NULL DEFAULT 8,
  max_reps_snapshot INTEGER NOT NULL DEFAULT 12,
  rest_seconds_snapshot INTEGER DEFAULT 120,
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS session_exercises_sess_idx ON session_exercises(session_id);

CREATE TABLE IF NOT EXISTS workout_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_exercise_id UUID NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL,
  weight_kg NUMERIC(7,2),
  reps INTEGER,
  rir NUMERIC(4,1),
  rpe NUMERIC(4,1),
  rest_seconds INTEGER,
  is_warmup BOOLEAN NOT NULL DEFAULT FALSE,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  client_key VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS workout_sets_se_idx ON workout_sets(session_exercise_id);
CREATE UNIQUE INDEX IF NOT EXISTS workout_sets_client_key_idx ON workout_sets(session_exercise_id, client_key);

CREATE TABLE IF NOT EXISTS body_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  measurement_type VARCHAR(40) NOT NULL,
  value NUMERIC(7,2) NOT NULL,
  unit VARCHAR(16) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS body_measurements_user_idx ON body_measurements(user_id);

CREATE TABLE IF NOT EXISTS personal_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  record_type VARCHAR(40) NOT NULL,
  value NUMERIC(10,2) NOT NULL,
  context_value VARCHAR(120) NOT NULL DEFAULT '',
  achieved_at TIMESTAMPTZ NOT NULL,
  source_set_id UUID,
  session_id UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS pr_unique_idx ON personal_records(user_id, exercise_id, record_type);
CREATE INDEX IF NOT EXISTS pr_user_idx ON personal_records(user_id);
`;

const MUSCLE_GROUPS_SEED = [
  { name: "Chest", slug: "chest" },
  { name: "Back", slug: "back" },
  { name: "Shoulders", slug: "shoulders" },
  { name: "Triceps", slug: "triceps" },
  { name: "Biceps & Arms", slug: "arms" },
  { name: "Quads", slug: "quads" },
  { name: "Hamstrings", slug: "hamstrings" },
  { name: "Glutes", slug: "glutes" },
  { name: "Calves", slug: "calves" },
  { name: "Core", slug: "core" },
] as const;

interface ExerciseSeedDef {
  name: string;
  equipment: string;
  movementPattern: string;
  category: string;
  description: string;
  instructions: string;
  imageUrl: string;
  primary: { slug: string; headFocus: string };
  secondary: Array<{ slug: string; headFocus: string }>;
}

const EXERCISES_SEED: ExerciseSeedDef[] = [
  {
    name: "Bench Press",
    equipment: "barbell",
    movementPattern: "horizontal_push",
    category: "strength",
    description: "Classic flat barbell press targeting the sternal pectoralis major, anterior deltoids, and triceps.",
    instructions: "Retract shoulder blades, plant feet firmly, lower bar to mid-chest with control, press to lockout.",
    imageUrl: "/exercises/bench-press.svg",
    primary: { slug: "chest", headFocus: "Sternal / middle fibres" },
    secondary: [
      { slug: "shoulders", headFocus: "Anterior deltoid" },
      { slug: "triceps", headFocus: "Lateral & medial heads" },
    ],
  },
  {
    name: "Pull-ups",
    equipment: "bodyweight",
    movementPattern: "vertical_pull",
    category: "hypertrophy",
    description: "Vertical bodyweight pull building upper-back width and arm strength.",
    instructions: "Grip slightly wider than shoulder width, depress scapulae, pull chest toward the bar.",
    imageUrl: "/exercises/pull-ups.svg",
    primary: { slug: "back", headFocus: "Latissimus dorsi & teres major" },
    secondary: [
      { slug: "arms", headFocus: "Biceps brachii & brachioradialis" },
      { slug: "core", headFocus: "Spinal stabilizers" },
    ],
  },
  {
    name: "Incline Press",
    equipment: "dumbbell",
    movementPattern: "horizontal_push",
    category: "hypertrophy",
    description: "Incline dumbbell press emphasizing the clavicular (upper) chest fibres.",
    instructions: "Set bench to 30°, keep elbows tucked ~45°, lower dumbbells to upper chest and press smoothly.",
    imageUrl: "/exercises/incline-press.svg",
    primary: { slug: "chest", headFocus: "Clavicular / upper fibres" },
    secondary: [
      { slug: "shoulders", headFocus: "Anterior deltoid" },
      { slug: "triceps", headFocus: "Lateral head" },
    ],
  },
  {
    name: "Single-Arm Row",
    equipment: "dumbbell",
    movementPattern: "horizontal_pull",
    category: "hypertrophy",
    description: "Unilateral dumbbell row targeting lats, rhomboids, and mid-back thickness.",
    instructions: "Brace non-working hand on bench, keep spine neutral, drive elbow back toward hip.",
    imageUrl: "/exercises/single-arm-row.svg",
    primary: { slug: "back", headFocus: "Latissimus dorsi & rhomboids" },
    secondary: [
      { slug: "arms", headFocus: "Biceps brachii & brachialis" },
      { slug: "shoulders", headFocus: "Posterior deltoid" },
    ],
  },
  {
    name: "Lateral Raise",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Shoulder abduction isolation targeting the lateral deltoid for shoulder width.",
    instructions: "Raise dumbbells slightly in front of the torso plane to shoulder height with soft elbows.",
    imageUrl: "/exercises/lateral-raise.svg",
    primary: { slug: "shoulders", headFocus: "Lateral deltoid" },
    secondary: [{ slug: "back", headFocus: "Upper trapezius" }],
  },
  {
    name: "Tricep Extension",
    equipment: "cable",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Cable extension training elbow extension across the triceps heads.",
    instructions: "Keep upper arms pinned beside torso, fully extend elbows, control the eccentric.",
    imageUrl: "/exercises/tricep-extension.svg",
    primary: { slug: "triceps", headFocus: "Long & lateral heads" },
    secondary: [],
  },
  {
    name: "Dumbbell Curl",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Standing supinated curl targeting the biceps brachii.",
    instructions: "Keep elbows at sides without swinging torso, curl and supinate wrist at the top.",
    imageUrl: "/exercises/dumbbell-curl.svg",
    primary: { slug: "arms", headFocus: "Biceps brachii (short & long heads)" },
    secondary: [],
  },
  {
    name: "Squat",
    equipment: "barbell",
    movementPattern: "squat",
    category: "strength",
    description: "High-bar or low-bar barbell back squat for foundational lower-body strength.",
    instructions: "Brace core, break at hips and knees simultaneously, descend to parallel or below, drive through mid-foot.",
    imageUrl: "/exercises/squat.svg",
    primary: { slug: "quads", headFocus: "Vastus lateralis & vastus medialis" },
    secondary: [
      { slug: "glutes", headFocus: "Gluteus maximus" },
      { slug: "core", headFocus: "Spinal stabilizers" },
    ],
  },
  {
    name: "Romanian Deadlift",
    equipment: "barbell",
    movementPattern: "hinge",
    category: "hypertrophy",
    description: "Hip-hinge barbell movement targeting hamstrings and glutes under loaded stretch.",
    instructions: "Maintain soft knees, push hips straight back keeping bar close to thighs, drive hips forward.",
    imageUrl: "/exercises/romanian-deadlift.svg",
    primary: { slug: "hamstrings", headFocus: "Biceps femoris & semitendinosus" },
    secondary: [
      { slug: "glutes", headFocus: "Gluteus maximus" },
      { slug: "back", headFocus: "Spinal erectors" },
    ],
  },
  {
    name: "Bulgarian Split Squat",
    equipment: "dumbbell",
    movementPattern: "lunge",
    category: "hypertrophy",
    description: "Unilateral split squat challenging quads, glutes, and single-leg stability.",
    instructions: "Rear foot elevated on bench, lower back knee toward floor keeping front shin controlled.",
    imageUrl: "/exercises/bulgarian-split-squat.svg",
    primary: { slug: "quads", headFocus: "Rectus femoris & vastus medialis" },
    secondary: [{ slug: "glutes", headFocus: "Gluteus maximus & medius" }],
  },
  {
    name: "Leg Curl",
    equipment: "machine",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Seated or lying knee flexion isolation for hamstrings.",
    instructions: "Align knee joint with machine pivot, curl pad smoothly, control the return.",
    imageUrl: "/exercises/leg-curl.svg",
    primary: { slug: "hamstrings", headFocus: "Hamstrings" },
    secondary: [],
  },
  {
    name: "Leg Extension",
    equipment: "machine",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Machine knee extension emphasizing the quadriceps including rectus femoris.",
    instructions: "Keep hips seated firmly, extend knees to full contraction, pause briefly at top.",
    imageUrl: "/exercises/leg-extension.svg",
    primary: { slug: "quads", headFocus: "Rectus femoris & vastus lateralis" },
    secondary: [],
  },
  {
    name: "Calf Raise",
    equipment: "machine",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Standing calf raise for gastrocnemius and soleus hypertrophy.",
    instructions: "Pause at the bottom stretch for 1–2 seconds, press onto toes to peak contraction.",
    imageUrl: "/exercises/calf-raise.svg",
    primary: { slug: "calves", headFocus: "Gastrocnemius & soleus" },
    secondary: [],
  },
  {
    name: "Overhead Press",
    equipment: "barbell",
    movementPattern: "vertical_push",
    category: "strength",
    description: "Standing barbell press building overhead strength across deltoids and triceps.",
    instructions: "Brace glutes and abs, press bar vertically past face, lock out overhead.",
    imageUrl: "/exercises/overhead-press.svg",
    primary: { slug: "shoulders", headFocus: "Anterior & lateral deltoid" },
    secondary: [
      { slug: "triceps", headFocus: "Long & medial heads" },
      { slug: "core", headFocus: "Transverse abdominis" },
    ],
  },
  {
    name: "Barbell Row",
    equipment: "barbell",
    movementPattern: "horizontal_pull",
    category: "strength",
    description: "Bent-over barbell row for overall back thickness and pulling strength.",
    instructions: "Hinge torso to ~45°, pull bar toward lower ribs, squeeze shoulder blades together.",
    imageUrl: "/exercises/barbell-row.svg",
    primary: { slug: "back", headFocus: "Rhomboids, trapezius & lats" },
    secondary: [
      { slug: "arms", headFocus: "Biceps brachii" },
      { slug: "shoulders", headFocus: "Posterior deltoid" },
    ],
  },
  {
    name: "Close-Grip Bench Press",
    equipment: "barbell",
    movementPattern: "horizontal_push",
    category: "strength",
    description: "Narrow-grip flat bench press shifting greater demand onto triceps and inner chest.",
    instructions: "Grip shoulder-width, keep elbows tucked close to torso, press explosively.",
    imageUrl: "/exercises/close-grip-bench-press.svg",
    primary: { slug: "triceps", headFocus: "Lateral & medial heads" },
    secondary: [
      { slug: "chest", headFocus: "Sternal pectoralis major" },
      { slug: "shoulders", headFocus: "Anterior deltoid" },
    ],
  },
  {
    name: "Lat Pulldown",
    equipment: "cable",
    movementPattern: "vertical_pull",
    category: "hypertrophy",
    description: "Cable pulldown targeting latissimus dorsi width with adjustable resistance.",
    instructions: "Pull bar to upper chest by driving elbows down toward hips.",
    imageUrl: "/exercises/lat-pulldown.svg",
    primary: { slug: "back", headFocus: "Latissimus dorsi" },
    secondary: [{ slug: "arms", headFocus: "Biceps brachii" }],
  },
  {
    name: "Dips",
    equipment: "bodyweight",
    movementPattern: "vertical_push",
    category: "hypertrophy",
    description: "Parallel bar dips targeting lower chest fibres, triceps, and anterior delts.",
    instructions: "Lean torso slightly forward for chest emphasis, descend to 90° elbow bend, press up.",
    imageUrl: "/exercises/dips.svg",
    primary: { slug: "chest", headFocus: "Lower-region emphasis" },
    secondary: [
      { slug: "triceps", headFocus: "Long & lateral heads" },
      { slug: "shoulders", headFocus: "Anterior deltoid" },
    ],
  },
  {
    name: "Rear Delt Fly",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Bent-over or cable reverse fly targeting the posterior deltoid and mid-traps.",
    instructions: "Hinge at hips, sweep arms out wide in an arc without shrugging.",
    imageUrl: "/exercises/rear-delt-fly.svg",
    primary: { slug: "shoulders", headFocus: "Posterior deltoid" },
    secondary: [{ slug: "back", headFocus: "Rhomboids & middle trapezius" }],
  },
  {
    name: "Hammer Curls",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Neutral-grip dumbbell curl emphasizing brachialis and brachioradialis alongside biceps.",
    instructions: "Keep palms facing each other throughout the rep, curl smoothly without elbow drift.",
    imageUrl: "/exercises/hammer-curls.svg",
    primary: { slug: "arms", headFocus: "Brachialis & brachioradialis" },
    secondary: [],
  },
  {
    name: "Deadlift",
    equipment: "barbell",
    movementPattern: "hinge",
    category: "strength",
    description: "Conventional barbell deadlift for total posterior chain and grip strength.",
    instructions: "Set bar over mid-foot, pull slack out of bar, push floor away and lock hips through.",
    imageUrl: "/exercises/deadlift.svg",
    primary: { slug: "back", headFocus: "Spinal erectors & trapezius" },
    secondary: [
      { slug: "hamstrings", headFocus: "Hamstrings" },
      { slug: "glutes", headFocus: "Gluteus maximus" },
    ],
  },
  {
    name: "Front Squat",
    equipment: "barbell",
    movementPattern: "squat",
    category: "strength",
    description: "Front-racked barbell squat emphasizing upright torso and high quad recruitment.",
    instructions: "Keep elbows high, descend straight down between heels, drive up keeping chest proud.",
    imageUrl: "/exercises/front-squat.svg",
    primary: { slug: "quads", headFocus: "Quadriceps" },
    secondary: [
      { slug: "core", headFocus: "Rectus abdominis & spinal stabilizers" },
      { slug: "glutes", headFocus: "Gluteus maximus" },
    ],
  },
  {
    name: "Leg Press",
    equipment: "machine",
    movementPattern: "squat",
    category: "hypertrophy",
    description: "Guided sled press allowing high lower-body volume without spinal loading.",
    instructions: "Place feet shoulder-width, lower sled deep without lifting lower back off pad, press.",
    imageUrl: "/exercises/leg-press.svg",
    primary: { slug: "quads", headFocus: "Vastus lateralis & medialis" },
    secondary: [{ slug: "glutes", headFocus: "Gluteus maximus" }],
  },
  {
    name: "Cable Fly",
    equipment: "cable",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Constant-tension chest fly targeting sternal and lower pectorals.",
    instructions: "Maintain slight elbow bend, bring hands together in front of chest, feel stretch on return.",
    imageUrl: "/exercises/cable-fly.svg",
    primary: { slug: "chest", headFocus: "Sternal / middle fibres" },
    secondary: [{ slug: "shoulders", headFocus: "Anterior deltoid" }],
  },
  {
    name: "Face Pull",
    equipment: "cable",
    movementPattern: "horizontal_pull",
    category: "hypertrophy",
    description: "Rope pull to forehead level for rear delts, external rotators, and scapular health.",
    instructions: "Pull rope toward forehead while externally rotating hands back.",
    imageUrl: "/exercises/face-pull.svg",
    primary: { slug: "shoulders", headFocus: "Posterior deltoid" },
    secondary: [{ slug: "back", headFocus: "Middle trapezius & rhomboids" }],
  },
  {
    name: "Hanging Leg Raise",
    equipment: "bodyweight",
    movementPattern: "core",
    category: "hypertrophy",
    description: "Core flexion movement targeting rectus abdominis and obliques.",
    instructions: "Hang from bar, curl pelvis upward rather than swinging legs.",
    imageUrl: "/exercises/hanging-leg-raise.svg",
    primary: { slug: "core", headFocus: "Rectus abdominis" },
    secondary: [{ slug: "core", headFocus: "Obliques" }],
  },
  {
    name: "Overhead Cable Tricep Extension",
    equipment: "cable",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Overhead rope extension placing the triceps long head under maximum stretch.",
    instructions: "Face away from low/mid pulley, keep elbows pointed forward, extend cleanly overhead.",
    imageUrl: "/exercises/overhead-cable-tricep-extension.svg",
    primary: { slug: "triceps", headFocus: "Long-head stretch emphasis" },
    secondary: [{ slug: "core", headFocus: "Spinal stabilizers" }],
  },
  {
    name: "Seated Cable Row",
    equipment: "cable",
    movementPattern: "horizontal_pull",
    category: "hypertrophy",
    description: "Seated cable row building mid-back density, rhomboids, and lower-lat thickness.",
    instructions: "Sit tall, let scapulae protract forward for a stretch, pull handle to navel and squeeze.",
    imageUrl: "/exercises/seated-cable-row.svg",
    primary: { slug: "back", headFocus: "Rhomboids, middle trapezius & lats" },
    secondary: [
      { slug: "arms", headFocus: "Biceps brachii" },
      { slug: "shoulders", headFocus: "Posterior deltoid" },
    ],
  },
  {
    name: "Barbell Shrugs",
    equipment: "barbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Loaded scapular elevation targeting upper trapezius fullness and neck stability.",
    instructions: "Hold bar at thighs, elevate shoulders straight toward ears without rolling, pause at top.",
    imageUrl: "/exercises/barbell-shrugs.svg",
    primary: { slug: "back", headFocus: "Upper trapezius" },
    secondary: [{ slug: "arms", headFocus: "Brachioradialis (grip)" }],
  },
  {
    name: "Incline Dumbbell Curl",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Incline bench curl stretching the biceps long head behind the torso.",
    instructions: "Set bench to 45°, let arms hang straight down, curl with elbows pinned back.",
    imageUrl: "/exercises/incline-dumbbell-curl.svg",
    primary: { slug: "arms", headFocus: "Long-head emphasis" },
    secondary: [],
  },
  {
    name: "Seated Dumbbell Shoulder Press",
    equipment: "dumbbell",
    movementPattern: "vertical_push",
    category: "hypertrophy",
    description: "Seated overhead dumbbell press for balanced anterior and lateral deltoid growth.",
    instructions: "Set bench upright ~80°, lower dumbbells to ear height, press up without arching.",
    imageUrl: "/exercises/seated-dumbbell-shoulder-press.svg",
    primary: { slug: "shoulders", headFocus: "Anterior & lateral deltoid" },
    secondary: [{ slug: "triceps", headFocus: "Lateral & medial heads" }],
  },
  {
    name: "Cable Lateral Raise",
    equipment: "cable",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Single-arm cable lateral raise delivering constant tension at the bottom stretch.",
    instructions: "Set pulley to wrist height, sweep arm outward in scapular plane to shoulder height.",
    imageUrl: "/exercises/cable-lateral-raise.svg",
    primary: { slug: "shoulders", headFocus: "Lateral deltoid" },
    secondary: [{ slug: "back", headFocus: "Upper trapezius" }],
  },
  {
    name: "Skull Crushers",
    equipment: "barbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Lying EZ-bar / barbell triceps extension loading all three triceps heads.",
    instructions: "Angle upper arms slightly behind vertical, lower bar behind forehead, extend smoothly.",
    imageUrl: "/exercises/skull-crushers.svg",
    primary: { slug: "triceps", headFocus: "Long, lateral & medial heads" },
    secondary: [{ slug: "shoulders", headFocus: "Anterior deltoid stabilizers" }],
  },
  {
    name: "Preacher Curl",
    equipment: "dumbbell",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Supported arm curl emphasizing the biceps short head and peak tension at the bottom.",
    instructions: "Rest triceps flat on angled pad, lower under control to full extension, curl cleanly.",
    imageUrl: "/exercises/preacher-curl.svg",
    primary: { slug: "arms", headFocus: "Short-head emphasis" },
    secondary: [],
  },
  {
    name: "Cable Crunch",
    equipment: "cable",
    movementPattern: "core",
    category: "hypertrophy",
    description: "Kneeling rope crunch for progressive spinal flexion overload of the abs.",
    instructions: "Lock hips stationary, curl ribcage down toward pelvis using the abs.",
    imageUrl: "/exercises/cable-crunch.svg",
    primary: { slug: "core", headFocus: "Rectus abdominis" },
    secondary: [{ slug: "core", headFocus: "Obliques" }],
  },
  {
    name: "Barbell Hip Thrust",
    equipment: "barbell",
    movementPattern: "hinge",
    category: "hypertrophy",
    description: "Bench-supported hip extension for maximal gluteus maximus peak contraction.",
    instructions: "Rest mid-scapulae on bench, keep shins vertical at top, drive hips to full lockout.",
    imageUrl: "/exercises/barbell-hip-thrust.svg",
    primary: { slug: "glutes", headFocus: "Gluteus maximus" },
    secondary: [{ slug: "hamstrings", headFocus: "Hamstrings" }],
  },
  {
    name: "Seated Calf Raise",
    equipment: "machine",
    movementPattern: "isolation",
    category: "hypertrophy",
    description: "Bent-knee calf raise isolating the soleus for lower-leg thickness.",
    instructions: "Pause in deep ankle dorsiflexion at the bottom, drive onto balls of feet.",
    imageUrl: "/exercises/seated-calf-raise.svg",
    primary: { slug: "calves", headFocus: "Soleus emphasis" },
    secondary: [],
  },
];

const DEFAULT_UPPER_LOWER_DAYS: Array<{
  dayName: string;
  dayType: string;
  description: string;
  estimatedMinutes: number;
  exercises: Array<{
    name: string;
    sets: number;
    minReps: number;
    maxReps: number;
    restSeconds: number;
    targetWeight: number | null;
    notes?: string;
  }>;
}> = [
  {
    dayName: "Monday — Upper A",
    dayType: "training",
    description: "Heavy horizontal push & vertical pull emphasis with arm isolation.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Bench Press", sets: 4, minReps: 3, maxReps: 5, restSeconds: 180, targetWeight: 52.5 },
      { name: "Pull-ups", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: null },
      { name: "Incline Press", sets: 3, minReps: 6, maxReps: 8, restSeconds: 120, targetWeight: 20 },
      { name: "Single-Arm Row", sets: 3, minReps: 8, maxReps: 10, restSeconds: 90, targetWeight: 25 },
      { name: "Lateral Raise", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 7.5 },
      { name: "Tricep Extension", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 17.5 },
      { name: "Dumbbell Curl", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 10 },
    ],
  },
  {
    dayName: "Tuesday — Lower A",
    dayType: "training",
    description: "Heavy squat focus with hamstring, unilateral quad, and calf volume.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Squat", sets: 4, minReps: 3, maxReps: 5, restSeconds: 180, targetWeight: 75 },
      { name: "Romanian Deadlift", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 70 },
      { name: "Bulgarian Split Squat", sets: 3, minReps: 6, maxReps: 8, restSeconds: 120, targetWeight: 16, notes: "6–8 reps per leg" },
      { name: "Leg Curl", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: 40 },
      { name: "Leg Extension", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: 45 },
      { name: "Calf Raise", sets: 3, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 55 },
    ],
  },
  {
    dayName: "Wednesday — Rest",
    dayType: "rest",
    description: "Active recovery, light walking, mobility, and sleep focus.",
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    dayName: "Thursday — Upper B",
    dayType: "training",
    description: "Vertical push & horizontal pull emphasis with rear delts and arms.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Overhead Press", sets: 4, minReps: 3, maxReps: 5, restSeconds: 180, targetWeight: 40 },
      { name: "Barbell Row", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 55 },
      { name: "Close-Grip Bench Press", sets: 3, minReps: 6, maxReps: 8, restSeconds: 120, targetWeight: 45 },
      { name: "Lat Pulldown", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: 50 },
      { name: "Dips", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: null },
      { name: "Rear Delt Fly", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 7.5 },
      { name: "Hammer Curls", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 12 },
    ],
  },
  {
    dayName: "Friday — Lower B",
    dayType: "training",
    description: "Heavy deadlift focus paired with front squats and leg machine hypertrophy.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Deadlift", sets: 4, minReps: 3, maxReps: 5, restSeconds: 180, targetWeight: 95 },
      { name: "Front Squat", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 55 },
      { name: "Leg Press", sets: 3, minReps: 10, maxReps: 12, restSeconds: 120, targetWeight: 130 },
      { name: "Leg Curl", sets: 3, minReps: 6, maxReps: 8, restSeconds: 90, targetWeight: 45 },
      { name: "Leg Extension", sets: 3, minReps: 6, maxReps: 8, restSeconds: 90, targetWeight: 50 },
      { name: "Calf Raise", sets: 2, minReps: 15, maxReps: 15, restSeconds: 60, targetWeight: 55 },
    ],
  },
  {
    dayName: "Saturday — Rest",
    dayType: "rest",
    description: "Rest and recovery day.",
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    dayName: "Sunday — Rest",
    dayType: "rest",
    description: "Rest and recovery day before next training week.",
    estimatedMinutes: 0,
    exercises: [],
  },
];

export async function createDefaultUpperLowerPlanForUser(
  db: AppDatabase,
  userId: string,
  activate: boolean = true
): Promise<string> {
  return createSeededPlanFromTemplate(db, userId, {
    name: "4-Day Upper/Lower — Strength + Size",
    description:
      "Balanced 4-day Upper/Lower split combining heavy compound strength (3–5 reps) with targeted hypertrophy accessories.",
    goal: "strength_and_size",
    experienceLevel: "intermediate",
    scheduleType: "weekly",
    versionLabel: "v1 — Initial 4-Day Upper/Lower",
    changeSummary: "Seeded default 4-Day Upper/Lower Strength + Size template",
    days: DEFAULT_UPPER_LOWER_DAYS,
    activate,
  });
}

const DEFAULT_PPL_DAYS: typeof DEFAULT_UPPER_LOWER_DAYS = [
  {
    dayName: "Day 1 — Push A (Chest, Delts, Triceps)",
    dayType: "training",
    description:
      "Complete upper/mid/lower chest stimulation with front & lateral delts and long/lateral triceps heads.",
    estimatedMinutes: 70,
    exercises: [
      { name: "Incline Press", sets: 4, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 22.5, notes: "Upper clavicular chest" },
      { name: "Bench Press", sets: 3, minReps: 6, maxReps: 8, restSeconds: 180, targetWeight: 55, notes: "Mid sternal chest" },
      { name: "Cable Fly", sets: 3, minReps: 10, maxReps: 12, restSeconds: 75, targetWeight: 12.5, notes: "Full inner/lower chest stretch & squeeze" },
      { name: "Overhead Press", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 40, notes: "Anterior & lateral deltoids" },
      { name: "Lateral Raise", sets: 4, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 7.5, notes: "Medial delt shoulder width" },
      { name: "Overhead Cable Tricep Extension", sets: 3, minReps: 10, maxReps: 12, restSeconds: 75, targetWeight: 20, notes: "Triceps long-head stretch" },
      { name: "Tricep Extension", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 22.5, notes: "Lateral & medial triceps heads" },
    ],
  },
  {
    dayName: "Day 2 — Pull A (Back Width, Thickness, Traps, Biceps)",
    dayType: "training",
    description:
      "Full back development across lats, rhomboids, traps, rear delts, biceps long head, and forearms.",
    estimatedMinutes: 70,
    exercises: [
      { name: "Pull-ups", sets: 4, minReps: 6, maxReps: 10, restSeconds: 150, targetWeight: null, notes: "Lat width & teres major" },
      { name: "Barbell Row", sets: 4, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 60, notes: "Mid-back thickness & rhomboids" },
      { name: "Seated Cable Row", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: 50, notes: "Full scapular protraction & squeeze" },
      { name: "Face Pull", sets: 4, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 17.5, notes: "Rear delts & external rotators" },
      { name: "Barbell Shrugs", sets: 3, minReps: 10, maxReps: 12, restSeconds: 75, targetWeight: 70, notes: "Upper trapezius" },
      { name: "Incline Dumbbell Curl", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 10, notes: "Biceps long-head stretch" },
      { name: "Hammer Curls", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 12, notes: "Brachialis & brachioradialis" },
    ],
  },
  {
    dayName: "Day 3 — Legs A (Quads, Hamstrings, Calves, Core)",
    dayType: "training",
    description:
      "Quad-dominant lower session paired with hamstring hinge/curl, standing calves, and lower abs.",
    estimatedMinutes: 70,
    exercises: [
      { name: "Squat", sets: 4, minReps: 5, maxReps: 7, restSeconds: 180, targetWeight: 77.5, notes: "Quad sweep & glutes" },
      { name: "Romanian Deadlift", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 72.5, notes: "Lengthened hamstring overload" },
      { name: "Leg Press", sets: 3, minReps: 10, maxReps: 12, restSeconds: 120, targetWeight: 135, notes: "Deep quad volume" },
      { name: "Leg Curl", sets: 3, minReps: 10, maxReps: 12, restSeconds: 90, targetWeight: 42.5, notes: "Hamstring knee flexion" },
      { name: "Leg Extension", sets: 3, minReps: 12, maxReps: 15, restSeconds: 75, targetWeight: 47.5, notes: "Rectus femoris peak" },
      { name: "Calf Raise", sets: 4, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 57.5, notes: "Gastrocnemius stretch & pause" },
      { name: "Hanging Leg Raise", sets: 3, minReps: 10, maxReps: 15, restSeconds: 60, targetWeight: null, notes: "Rectus abdominis & lower core" },
    ],
  },
  {
    dayName: "Day 4 — Push B (Shoulder Mass, Upper/Lower Chest, Triceps)",
    dayType: "training",
    description:
      "Deltoid-focused push day hitting lower chest dips, constant-tension side delts, and all 3 tricep heads.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Seated Dumbbell Shoulder Press", sets: 4, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 20, notes: "Anterior & medial deltoid mass" },
      { name: "Incline Press", sets: 3, minReps: 8, maxReps: 10, restSeconds: 120, targetWeight: 20, notes: "Clavicular chest" },
      { name: "Dips", sets: 3, minReps: 8, maxReps: 12, restSeconds: 120, targetWeight: null, notes: "Lower pectoral fibres & triceps" },
      { name: "Cable Lateral Raise", sets: 4, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 7.5, notes: "Constant-tension side delts" },
      { name: "Cable Fly", sets: 3, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 12.5, notes: "Sternal chest pump" },
      { name: "Skull Crushers", sets: 3, minReps: 8, maxReps: 12, restSeconds: 90, targetWeight: 25, notes: "Full triceps overload" },
    ],
  },
  {
    dayName: "Day 5 — Pull B (Upper Back, Rear Delts, Short-Head Biceps, Core)",
    dayType: "training",
    description:
      "Lat pulldown & unilateral row paired with rear delts, biceps short head, forearms, and weighted abs.",
    estimatedMinutes: 65,
    exercises: [
      { name: "Lat Pulldown", sets: 4, minReps: 8, maxReps: 10, restSeconds: 120, targetWeight: 52.5, notes: "Wide lat sweep" },
      { name: "Single-Arm Row", sets: 3, minReps: 8, maxReps: 10, restSeconds: 90, targetWeight: 25, notes: "Unilateral lat & rhomboid stretch" },
      { name: "Rear Delt Fly", sets: 4, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 7.5, notes: "Posterior deltoid isolation" },
      { name: "Preacher Curl", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 12.5, notes: "Biceps short head & peak" },
      { name: "Hammer Curls", sets: 3, minReps: 10, maxReps: 12, restSeconds: 60, targetWeight: 12, notes: "Brachialis & forearm thickness" },
      { name: "Cable Crunch", sets: 3, minReps: 12, maxReps: 15, restSeconds: 60, targetWeight: 30, notes: "Weighted rectus abdominis" },
    ],
  },
  {
    dayName: "Day 6 — Legs B (Posterior Chain, Glutes, Quads, Soleus)",
    dayType: "training",
    description:
      "Posterior-chain and glute focus with front squats, split squats, hip thrusts, and seated soleus calves.",
    estimatedMinutes: 70,
    exercises: [
      { name: "Deadlift", sets: 3, minReps: 4, maxReps: 6, restSeconds: 180, targetWeight: 97.5, notes: "Spinal erectors, hamstrings, glutes & traps" },
      { name: "Front Squat", sets: 3, minReps: 6, maxReps: 8, restSeconds: 150, targetWeight: 57.5, notes: "Upright quads & vastus medialis" },
      { name: "Bulgarian Split Squat", sets: 3, minReps: 8, maxReps: 10, restSeconds: 120, targetWeight: 16, notes: "8–10 reps per leg — quads & glutes" },
      { name: "Barbell Hip Thrust", sets: 3, minReps: 8, maxReps: 12, restSeconds: 120, targetWeight: 80, notes: "Gluteus maximus peak" },
      { name: "Leg Curl", sets: 3, minReps: 8, maxReps: 10, restSeconds: 90, targetWeight: 45, notes: "Hamstrings" },
      { name: "Seated Calf Raise", sets: 4, minReps: 15, maxReps: 20, restSeconds: 60, targetWeight: 35, notes: "Soleus lower-leg thickness" },
    ],
  },
  {
    dayName: "Day 7 — Rest & Recovery",
    dayType: "rest",
    description: "Full recovery day: walking, mobility work, hydration, and sleep.",
    estimatedMinutes: 0,
    exercises: [],
  },
];

export async function createCompletePplPlanForUser(
  db: AppDatabase,
  userId: string,
  activate: boolean = false
): Promise<string> {
  return createSeededPlanFromTemplate(db, userId, {
    name: "6-Day Push / Pull / Legs — Complete Development",
    description:
      "Full 6-day Push/Pull/Legs program hitting every muscle head (upper/mid/lower chest, front/side/rear delts, lats/rhomboids/traps, long/short biceps, all 3 triceps heads, quads, hamstrings, glutes, gastrocnemius/soleus calves, and core).",
    goal: "hypertrophy",
    experienceLevel: "intermediate",
    scheduleType: "weekly",
    versionLabel: "v1 — Complete Push/Pull/Legs",
    changeSummary: "Complete 6-day Push/Pull/Legs program covering every muscle group",
    days: DEFAULT_PPL_DAYS,
    activate,
  });
}

async function createSeededPlanFromTemplate(
  db: AppDatabase,
  userId: string,
  tpl: {
    name: string;
    description: string;
    goal: string;
    experienceLevel: string;
    scheduleType: string;
    versionLabel: string;
    changeSummary: string;
    days: typeof DEFAULT_UPPER_LOWER_DAYS;
    activate: boolean;
  }
): Promise<string> {
  const allExercises = await db.select().from(schema.exercises);
  const byName = new Map(allExercises.map((e) => [e.name.toLowerCase(), e.id]));

  if (tpl.activate) {
    await db
      .update(schema.workoutPlans)
      .set({ status: "paused", updatedAt: new Date() })
      .where(
        and(eq(schema.workoutPlans.userId, userId), eq(schema.workoutPlans.status, "active"))
      );
  }

  const [plan] = await db
    .insert(schema.workoutPlans)
    .values({
      userId,
      name: tpl.name,
      description: tpl.description,
      goal: tpl.goal,
      experienceLevel: tpl.experienceLevel,
      scheduleType: tpl.scheduleType,
      status: tpl.activate ? "active" : "draft",
      startDate: new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10),
    })
    .returning();

  const [version] = await db
    .insert(schema.workoutPlanVersions)
    .values({
      planId: plan.id,
      versionNumber: 1,
      name: tpl.versionLabel,
      changeSummary: tpl.changeSummary,
    })
    .returning();

  await db
    .update(schema.workoutPlans)
    .set({ currentVersionId: version.id })
    .where(eq(schema.workoutPlans.id, plan.id));

  for (let dIdx = 0; dIdx < tpl.days.length; dIdx++) {
    const dayDef = tpl.days[dIdx];
    const [day] = await db
      .insert(schema.planDays)
      .values({
        planVersionId: version.id,
        dayName: dayDef.dayName,
        sequenceOrder: dIdx + 1,
        dayType: dayDef.dayType,
        description: dayDef.description,
        estimatedMinutes: dayDef.estimatedMinutes,
      })
      .returning();

    for (let eIdx = 0; eIdx < dayDef.exercises.length; eIdx++) {
      const exDef = dayDef.exercises[eIdx];
      const exerciseId = byName.get(exDef.name.toLowerCase());
      if (!exerciseId) continue;

      await db.insert(schema.planExercises).values({
        planDayId: day.id,
        exerciseId,
        sequenceOrder: eIdx + 1,
        plannedSets: exDef.sets,
        minReps: exDef.minReps,
        maxReps: exDef.maxReps,
        targetWeight: exDef.targetWeight !== null ? String(exDef.targetWeight) : null,
        restSeconds: exDef.restSeconds,
        notes: exDef.notes ?? "",
      });
    }
  }

  return plan.id;
}

async function seedReferenceAndDemoData(
  db: AppDatabase,
  options?: { skipDemoUser?: boolean }
): Promise<void> {
  // 1. Seed muscle groups idempotently
  const existingMuscles = await db.select().from(schema.muscleGroups);
  const muscleBySlug = new Map(existingMuscles.map((m) => [m.slug, m.id]));

  for (const mg of MUSCLE_GROUPS_SEED) {
    if (!muscleBySlug.has(mg.slug)) {
      const [inserted] = await db
        .insert(schema.muscleGroups)
        .values({ name: mg.name, slug: mg.slug })
        .returning();
      muscleBySlug.set(mg.slug, inserted.id);
    }
  }

  // 2. Seed global exercises idempotently and backfill imageUrl on existing rows
  const existingExercises = await db.select().from(schema.exercises);
  const exerciseByName = new Map(existingExercises.map((e) => [e.name.toLowerCase(), e]));

  for (const exDef of EXERCISES_SEED) {
    const existingEx = exerciseByName.get(exDef.name.toLowerCase());
    if (!existingEx) {
      const [insertedEx] = await db
        .insert(schema.exercises)
        .values({
          ownerUserId: null,
          name: exDef.name,
          description: exDef.description,
          equipment: exDef.equipment,
          movementPattern: exDef.movementPattern,
          category: exDef.category,
          instructions: exDef.instructions,
          imageUrl: exDef.imageUrl,
          isCustom: false,
          isFavorite: ["Bench Press", "Squat", "Deadlift", "Overhead Press", "Pull-ups"].includes(
            exDef.name
          ),
        })
        .returning();
      exerciseByName.set(exDef.name.toLowerCase(), insertedEx);

      const primaryMgId = muscleBySlug.get(exDef.primary.slug);
      if (primaryMgId) {
        await db.insert(schema.exerciseMuscles).values({
          exerciseId: insertedEx.id,
          muscleGroupId: primaryMgId,
          role: "primary",
          headFocus: exDef.primary.headFocus,
        });
      }

      for (const sec of exDef.secondary) {
        const secMgId = muscleBySlug.get(sec.slug);
        if (secMgId) {
          await db.insert(schema.exerciseMuscles).values({
            exerciseId: insertedEx.id,
            muscleGroupId: secMgId,
            role: "secondary",
            headFocus: sec.headFocus,
          });
        }
      }
    } else if (!existingEx.imageUrl && exDef.imageUrl) {
      await db
        .update(schema.exercises)
        .set({ imageUrl: exDef.imageUrl })
        .where(eq(schema.exercises.id, existingEx.id));
    }
  }

  if (options?.skipDemoUser) return;

  // Ensure existing users receive the new 6-Day Push / Pull / Legs plan if they have no PPL plan yet
  const existingUsers = await db.select().from(schema.users);
  if (existingUsers.length > 0) {
    for (const u of existingUsers) {
      const userPlans = await db
        .select()
        .from(schema.workoutPlans)
        .where(eq(schema.workoutPlans.userId, u.id));
      const hasPpl = userPlans.some((p) =>
        p.name.toLowerCase().includes("push / pull / legs")
      );
      if (!hasPpl) {
        const hasActive = userPlans.some((p) => p.status === "active");
        await createCompletePplPlanForUser(db, u.id, !hasActive);
      }
    }
    return;
  }

  const passwordHash = await bcrypt.hash("Workout123!", 10);
  const [demoUser] = await db
    .insert(schema.users)
    .values({
      name: "Alex Mercer",
      email: "demo@ironpulse.app",
      passwordHash,
    })
    .returning();

  await db.insert(schema.userProfiles).values({
    userId: demoUser.id,
    weightKg: "77.4",
    heightCm: "179",
    experienceLevel: "intermediate",
    preferredUnits: "kg",
    timezone: "UTC",
    bodyweightLoadMode: "added_load",
    defaultRestSeconds: 120,
  });

  // Primary active plan: 4-Day Upper/Lower — Strength + Size
  const upperLowerPlanId = await createDefaultUpperLowerPlanForUser(db, demoUser.id, true);

  // Complete 6-Day Push / Pull / Legs plan
  await createCompletePplPlanForUser(db, demoUser.id, false);

  // Secondary draft plan so multi-plan switching is immediately demonstrable
  const [fbPlan] = await db
    .insert(schema.workoutPlans)
    .values({
      userId: demoUser.id,
      name: "3-Day Full Body Foundations",
      description: "High-frequency 3-day full-body split ideal for busy weeks.",
      goal: "general_fitness",
      experienceLevel: "beginner",
      scheduleType: "sequential",
      status: "draft",
    })
    .returning();

  const [fbVersion] = await db
    .insert(schema.workoutPlanVersions)
    .values({
      planId: fbPlan.id,
      versionNumber: 1,
      name: "v1 — 3-Day Full Body",
      changeSummary: "Draft alternative split",
    })
    .returning();

  await db
    .update(schema.workoutPlans)
    .set({ currentVersionId: fbVersion.id })
    .where(eq(schema.workoutPlans.id, fbPlan.id));

  const [fbDayA] = await db
    .insert(schema.planDays)
    .values({
      planVersionId: fbVersion.id,
      dayName: "Full Body A",
      sequenceOrder: 1,
      dayType: "training",
      description: "Squat, Bench Press, Barbell Row, Face Pull.",
      estimatedMinutes: 55,
    })
    .returning();

  for (const [idx, name] of ["Squat", "Bench Press", "Barbell Row", "Face Pull"].entries()) {
    const exRow = exerciseByName.get(name.toLowerCase());
    if (exRow) {
      await db.insert(schema.planExercises).values({
        planDayId: fbDayA.id,
        exerciseId: exRow.id,
        sequenceOrder: idx + 1,
        plannedSets: 3,
        minReps: 6,
        maxReps: 10,
        restSeconds: 120,
      });
    }
  }

  // Fetch version & days of the 4-Day Upper/Lower plan to build realistic 4-week history
  const [ulPlan] = await db
    .select()
    .from(schema.workoutPlans)
    .where(eq(schema.workoutPlans.id, upperLowerPlanId));

  const ulDays = await db
    .select()
    .from(schema.planDays)
    .where(eq(schema.planDays.planVersionId, ulPlan.currentVersionId!));

  const dayMap = new Map(ulDays.map((d) => [d.dayName, d]));
  const allPlanExercises = await db.select().from(schema.planExercises);

  // Seed 4 weeks of workouts (14 completed sessions across 28 days)
  const scheduleOffsets = [
    { daysAgo: 27, dayKey: "Monday — Upper A", weekIndex: 0 },
    { daysAgo: 26, dayKey: "Tuesday — Lower A", weekIndex: 0 },
    { daysAgo: 24, dayKey: "Thursday — Upper B", weekIndex: 0 },
    { daysAgo: 23, dayKey: "Friday — Lower B", weekIndex: 0 },
    { daysAgo: 20, dayKey: "Monday — Upper A", weekIndex: 1 },
    { daysAgo: 19, dayKey: "Tuesday — Lower A", weekIndex: 1 },
    { daysAgo: 17, dayKey: "Thursday — Upper B", weekIndex: 1 },
    { daysAgo: 16, dayKey: "Friday — Lower B", weekIndex: 1 },
    { daysAgo: 13, dayKey: "Monday — Upper A", weekIndex: 2 },
    { daysAgo: 12, dayKey: "Tuesday — Lower A", weekIndex: 2 },
    { daysAgo: 10, dayKey: "Thursday — Upper B", weekIndex: 2 },
    { daysAgo: 9, dayKey: "Friday — Lower B", weekIndex: 2 },
    { daysAgo: 6, dayKey: "Monday — Upper A", weekIndex: 3 },
    { daysAgo: 4, dayKey: "Tuesday — Lower A", weekIndex: 3 },
  ];

  const baseWeights: Record<string, number> = {
    "Bench Press": 47.5,
    "Pull-ups": 0,
    "Incline Press": 17.5,
    "Single-Arm Row": 22.5,
    "Lateral Raise": 6,
    "Tricep Extension": 15,
    "Dumbbell Curl": 10,
    "Squat": 67.5,
    "Romanian Deadlift": 62.5,
    "Bulgarian Split Squat": 14,
    "Leg Curl": 35,
    "Leg Extension": 40,
    "Calf Raise": 50,
    "Overhead Press": 35,
    "Barbell Row": 50,
    "Close-Grip Bench Press": 42.5,
    "Lat Pulldown": 45,
    "Dips": 0,
    "Rear Delt Fly": 6,
    "Hammer Curls": 10,
    "Deadlift": 85,
    "Front Squat": 50,
    "Leg Press": 115,
  };

  const collectedSetsForPR: Array<{
    id: string;
    exerciseId: string;
    sessionId: string;
    achievedAt: Date;
    weightKg: number | null;
    reps: number | null;
    completed: boolean;
    isWarmup: boolean;
  }> = [];

  for (const item of scheduleOffsets) {
    const planDay = dayMap.get(item.dayKey);
    if (!planDay) continue;

    const startedAt = new Date(Date.now() - item.daysAgo * 86400000);
    startedAt.setUTCHours(17, 30, 0, 0);
    const completedAt = new Date(startedAt.getTime() + 58 * 60 * 1000);

    const [session] = await db
      .insert(schema.workoutSessions)
      .values({
        userId: demoUser.id,
        planId: ulPlan.id,
        planVersionId: ulPlan.currentVersionId,
        planDayId: planDay.id,
        sessionName: planDay.dayName,
        startedAt,
        completedAt,
        status: "completed",
        notes:
          item.weekIndex === 3
            ? "Strong bar speed on top sets, kept 1-2 reps in reserve."
            : "Solid session, hit target rep ranges.",
      })
      .returning();

    const dayPlanExercises = allPlanExercises
      .filter((pe) => pe.planDayId === planDay.id)
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

    for (const pe of dayPlanExercises) {
      const exRow = existingExercises.find((e) => e.id === pe.exerciseId) ??
        (await db.select().from(schema.exercises).where(eq(schema.exercises.id, pe.exerciseId)))[0];
      if (!exRow) continue;

      const [se] = await db
        .insert(schema.sessionExercises)
        .values({
          sessionId: session.id,
          sourcePlanExerciseId: pe.id,
          exerciseId: pe.exerciseId,
          exerciseNameSnapshot: exRow.name,
          sequenceOrder: pe.sequenceOrder,
          plannedSetsSnapshot: pe.plannedSets,
          minRepsSnapshot: pe.minReps,
          maxRepsSnapshot: pe.maxReps,
          restSecondsSnapshot: pe.restSeconds,
          status: "completed",
        })
        .returning();

      const base = baseWeights[exRow.name] ?? 20;
      const isBw = exRow.equipment === "bodyweight";
      const weightProgression = isBw
        ? item.weekIndex >= 2
          ? 2.5
          : 0
        : item.weekIndex * (base >= 50 ? 2.5 : 1.25);
      const setWeight = Math.round((base + weightProgression) * 10) / 10;

      for (let sNum = 1; sNum <= pe.plannedSets; sNum++) {
        const repDrop = sNum >= pe.plannedSets && pe.maxReps > pe.minReps ? 0 : 1;
        const reps = Math.min(pe.maxReps, pe.minReps + (sNum <= 2 ? 1 : repDrop));
        const [ws] = await db
          .insert(schema.workoutSets)
          .values({
            sessionExerciseId: se.id,
            setNumber: sNum,
            weightKg: String(setWeight),
            reps,
            rir: "1.5",
            rpe: "8.5",
            isWarmup: false,
            completed: true,
            createdAt: completedAt,
            updatedAt: completedAt,
          })
          .returning();

        collectedSetsForPR.push({
          id: ws.id,
          exerciseId: pe.exerciseId,
          sessionId: session.id,
          achievedAt: completedAt,
          weightKg: setWeight,
          reps,
          completed: true,
          isWarmup: false,
        });
      }
    }
  }

  // Derive and insert Personal Records deterministically
  const prs = computePersonalRecords(collectedSetsForPR);
  for (const pr of prs) {
    await db.insert(schema.personalRecords).values({
      userId: demoUser.id,
      exerciseId: pr.exerciseId,
      recordType: pr.recordType,
      value: String(pr.value),
      contextValue: pr.contextValue,
      achievedAt: pr.achievedAt,
      sourceSetId: pr.sourceSetId,
      sessionId: pr.sessionId,
    });
  }

  // Seed 4 weeks of body measurements
  const measurementWeeks = [
    { daysAgo: 28, bw: "78.8", waist: "83.5", chest: "102.0", arm: "37.2" },
    { daysAgo: 21, bw: "78.4", waist: "83.0", chest: "102.3", arm: "37.4" },
    { daysAgo: 14, bw: "78.0", waist: "82.6", chest: "102.6", arm: "37.5" },
    { daysAgo: 7, bw: "77.7", waist: "82.1", chest: "103.0", arm: "37.7" },
    { daysAgo: 1, bw: "77.4", waist: "81.8", chest: "103.2", arm: "37.9" },
  ];

  for (const mw of measurementWeeks) {
    const dt = new Date(Date.now() - mw.daysAgo * 86400000);
    await db.insert(schema.bodyMeasurements).values([
      { userId: demoUser.id, measurementType: "bodyweight", value: mw.bw, unit: "kg", recordedAt: dt },
      { userId: demoUser.id, measurementType: "waist", value: mw.waist, unit: "cm", recordedAt: dt },
      { userId: demoUser.id, measurementType: "chest", value: mw.chest, unit: "cm", recordedAt: dt },
      { userId: demoUser.id, measurementType: "arm", value: mw.arm, unit: "cm", recordedAt: dt },
    ]);
  }
}

const globalBoot = globalThis as unknown as { __bootstrapPromise?: Promise<void> };

export async function ensureDbReady(): Promise<void> {
  if (!globalBoot.__bootstrapPromise) {
    globalBoot.__bootstrapPromise = (async () => {
      await runRawSql(DDL_SQL);
      const db = getDb();
      await seedReferenceAndDemoData(db);
    })().catch((err) => {
      globalBoot.__bootstrapPromise = undefined;
      throw err;
    });
  }
  return globalBoot.__bootstrapPromise;
}

export async function bootstrapDatabaseInstance(
  db: AppDatabase,
  execSql: (sqlStr: string) => Promise<void>,
  options?: { skipDemoUser?: boolean }
): Promise<void> {
  await execSql(DDL_SQL);
  await seedReferenceAndDemoData(db, options);
}
