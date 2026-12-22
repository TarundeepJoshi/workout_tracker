import fs from "fs";
import path from "path";

const OUT_DIR = path.join(process.cwd(), "public", "exercises");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Pose SVG drawings (x=10..185, y=15..175)
const POSES = {
  bench: `
    <!-- Flat Bench + Barbell Press -->
    <rect x="34" y="128" width="112" height="10" rx="3" fill="#475569"/>
    <rect x="48" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <rect x="124" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <!-- Lifter lying -->
    <circle cx="48" cy="113" r="10" fill="#94a3b8"/>
    <path d="M58 118 L112 118 L138 148" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <!-- Arms pressing up -->
    <path d="M76 116 L76 74" stroke="#e2e8f0" stroke-width="7" stroke-linecap="round"/>
    <!-- Barbell -->
    <line x1="36" y1="68" x2="118" y2="68" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <rect x="30" y="54" width="8" height="28" rx="2" fill="#f97316"/>
    <rect x="116" y="54" width="8" height="28" rx="2" fill="#f97316"/>
    <!-- Motion arrow -->
    <path d="M148 92 L148 56 M142 63 L148 54 L154 63" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  `,
  incline_bench: `
    <!-- Incline Bench -->
    <path d="M40 138 L92 92 L100 98 L48 144 Z" fill="#475569"/>
    <rect x="92" y="128" width="54" height="10" rx="3" fill="#475569"/>
    <rect x="50" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <rect x="130" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <!-- Lifter -->
    <circle cx="52" cy="88" r="10" fill="#94a3b8"/>
    <path d="M58 98 L96 124 L132 148" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M74 102 L82 60" stroke="#e2e8f0" stroke-width="7" stroke-linecap="round"/>
    <!-- Dumbbells/Bar -->
    <rect x="68" y="48" width="28" height="10" rx="3" fill="#f97316"/>
    <path d="M114 84 L114 50 M108 57 L114 48 L120 57" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  `,
  cable_fly: `
    <!-- Cable Fly Columns -->
    <rect x="22" y="26" width="8" height="136" rx="2" fill="#334155"/>
    <rect x="160" y="26" width="8" height="136" rx="2" fill="#334155"/>
    <!-- Lifter center -->
    <circle cx="95" cy="58" r="10" fill="#94a3b8"/>
    <path d="M95 70 L95 112 M95 112 L82 154 M95 112 L108 154" stroke="#cbd5e1" stroke-width="9" stroke-linecap="round" fill="none"/>
    <!-- Arms sweeping inward -->
    <path d="M95 76 L58 88 M95 76 L132 88" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="30" y1="54" x2="58" y2="88" stroke="#64748b" stroke-width="2" stroke-dasharray="3 2"/>
    <line x1="160" y1="54" x2="132" y2="88" stroke="#64748b" stroke-width="2" stroke-dasharray="3 2"/>
    <!-- Inward arrows -->
    <path d="M56 104 Q95 120 134 104" stroke="#f97316" stroke-width="2.5" fill="none"/>
    <path d="M84 107 L94 112 L84 117" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
    <path d="M106 107 L96 112 L106 117" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  dips: `
    <!-- Parallel Bars -->
    <rect x="52" y="88" width="8" height="72" rx="2" fill="#334155"/>
    <rect x="130" y="88" width="8" height="72" rx="2" fill="#334155"/>
    <line x1="46" y1="88" x2="144" y2="88" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
    <!-- Lifter leaning slightly -->
    <circle cx="98" cy="46" r="10" fill="#94a3b8"/>
    <path d="M95 58 L90 104 L88 138" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M94 64 L76 86 M94 64 L112 86" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M150 96 L150 56 M144 63 L150 54 L156 63" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  pullups: `
    <!-- Pull-up Bar -->
    <line x1="36" y1="34" x2="154" y2="34" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
    <line x1="44" y1="24" x2="44" y2="160" stroke="#334155" stroke-width="5"/>
    <line x1="146" y1="24" x2="146" y2="160" stroke="#334155" stroke-width="5"/>
    <!-- Lifter hanging & pulling -->
    <circle cx="95" cy="64" r="10" fill="#94a3b8"/>
    <path d="M95 76 L95 122 L88 150 M95 122 L104 150" stroke="#cbd5e1" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path d="M95 80 L70 36 M95 80 L120 36" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M164 102 L164 56 M158 63 L164 54 L170 63" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  lat_pulldown: `
    <!-- Pulldown Frame -->
    <line x1="56" y1="26" x2="138" y2="26" stroke="#475569" stroke-width="6" stroke-linecap="round"/>
    <line x1="134" y1="26" x2="134" y2="160" stroke="#334155" stroke-width="6"/>
    <rect x="64" y="118" width="44" height="8" rx="3" fill="#475569"/>
    <rect x="82" y="126" width="8" height="32" rx="2" fill="#334155"/>
    <!-- Seated Lifter -->
    <circle cx="86" cy="72" r="10" fill="#94a3b8"/>
    <path d="M86 84 L86 118 L108 118 L108 152" stroke="#cbd5e1" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M86 86 L62 52 M86 86 L110 52" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <line x1="50" y1="50" x2="122" y2="50" stroke="#f97316" stroke-width="4.5" stroke-linecap="round"/>
    <line x1="86" y1="26" x2="86" y2="50" stroke="#94a3b8" stroke-width="2"/>
    <path d="M40 54 L40 88 M34 81 L40 90 L46 81" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  barbell_row: `
    <!-- Hinged Barbell Row -->
    <circle cx="120" cy="74" r="10" fill="#94a3b8"/>
    <path d="M114 84 L74 102 L68 154 M74 102 L88 154" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M108 88 L108 126" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <!-- Barbell -->
    <line x1="78" y1="128" x2="142" y2="128" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="82" cy="128" r="13" fill="#f97316" opacity="0.9"/>
    <circle cx="138" cy="128" r="13" fill="#f97316" opacity="0.9"/>
    <path d="M156 126 L156 92 M150 99 L156 90 L162 99" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  seated_row: `
    <!-- Cable Row Bench -->
    <rect x="40" y="128" width="76" height="8" rx="3" fill="#475569"/>
    <rect x="148" y="34" width="10" height="126" rx="2" fill="#334155"/>
    <!-- Seated Lifter -->
    <circle cx="62" cy="74" r="10" fill="#94a3b8"/>
    <path d="M62 86 L62 126 L116 126" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M66 90 L102 100" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="102" y1="100" x2="148" y2="100" stroke="#94a3b8" stroke-width="2.5"/>
    <rect x="98" y="92" width="8" height="16" rx="2" fill="#f97316"/>
    <path d="M108 82 L76 82 M83 76 L74 82 L83 88" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  single_arm_row: `
    <!-- Bench + 1-Arm DB Row -->
    <rect x="42" y="114" width="78" height="10" rx="3" fill="#475569"/>
    <rect x="48" y="124" width="8" height="34" rx="2" fill="#334155"/>
    <rect x="106" y="124" width="8" height="34" rx="2" fill="#334155"/>
    <circle cx="116" cy="74" r="10" fill="#94a3b8"/>
    <path d="M108 82 L68 92 L64 114 M68 92 L48 154" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M104 86 L94 114" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/>
    <path d="M104 86 L118 122" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <rect x="108" y="122" width="20" height="10" rx="3" fill="#f97316"/>
    <path d="M144 128 L144 92 M138 99 L144 90 L150 99" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  ohp: `
    <!-- Standing Barbell OHP -->
    <circle cx="95" cy="64" r="10" fill="#94a3b8"/>
    <path d="M95 76 L95 118 L82 158 M95 118 L108 158" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M95 80 L76 42 M95 80 L114 42" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="48" y1="40" x2="142" y2="40" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <rect x="42" y="28" width="8" height="24" rx="2" fill="#f97316"/>
    <rect x="140" y="28" width="8" height="24" rx="2" fill="#f97316"/>
    <path d="M160 80 L160 40 M154 47 L160 38 L166 47" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  lateral_raise: `
    <!-- Standing Lateral Raise -->
    <circle cx="95" cy="54" r="10" fill="#94a3b8"/>
    <path d="M95 66 L95 112 L82 156 M95 112 L108 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M95 72 L46 74 M95 72 L144 74" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <rect x="36" y="69" width="14" height="10" rx="3" fill="#f97316"/>
    <rect x="140" y="69" width="14" height="10" rx="3" fill="#f97316"/>
    <path d="M46 106 Q40 90 46 78 M41 84 L46 76 L51 84" stroke="#f97316" stroke-width="2" fill="none"/>
    <path d="M144 106 Q150 90 144 78 M139 84 L144 76 L149 84" stroke="#f97316" stroke-width="2" fill="none"/>
  `,
  face_pull: `
    <!-- Cable Face Pull -->
    <rect x="26" y="26" width="10" height="134" rx="2" fill="#334155"/>
    <circle cx="122" cy="56" r="10" fill="#94a3b8"/>
    <path d="M122 68 L122 114 L106 156 M122 114 L136 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M120 74 L92 60" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="36" y1="54" x2="92" y2="60" stroke="#94a3b8" stroke-width="2.5"/>
    <circle cx="92" cy="60" r="5" fill="#f97316"/>
    <path d="M74 44 L106 44 M99 38 L108 44 L99 50" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  tricep_pushdown: `
    <!-- Cable Rope Pushdown -->
    <rect x="40" y="24" width="10" height="136" rx="2" fill="#334155"/>
    <line x1="45" y1="26" x2="88" y2="26" stroke="#475569" stroke-width="5"/>
    <circle cx="114" cy="54" r="10" fill="#94a3b8"/>
    <path d="M114 66 L114 114 L102 156 M114 114 L126 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M112 72 L106 96 L84 116" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <line x1="84" y1="26" x2="84" y2="116" stroke="#94a3b8" stroke-width="2.5"/>
    <rect x="78" y="114" width="12" height="6" rx="2" fill="#f97316"/>
    <path d="M68 88 L68 124 M62 117 L68 126 L74 117" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  tricep_overhead: `
    <!-- Overhead Cable Tricep Extension -->
    <rect x="34" y="24" width="10" height="136" rx="2" fill="#334155"/>
    <circle cx="112" cy="60" r="10" fill="#94a3b8"/>
    <path d="M110 72 L116 116 L100 156 M116 116 L130 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M110 74 L102 44 L132 42" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <line x1="44" y1="68" x2="102" y2="44" stroke="#94a3b8" stroke-width="2.5"/>
    <circle cx="132" cy="42" r="5" fill="#f97316"/>
    <path d="M108 28 L142 28 M135 22 L144 28 L135 34" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  skull_crusher: `
    <!-- Lying EZ-Bar Skull Crusher -->
    <rect x="34" y="128" width="112" height="10" rx="3" fill="#475569"/>
    <rect x="48" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <rect x="124" y="138" width="8" height="22" rx="2" fill="#334155"/>
    <circle cx="48" cy="113" r="10" fill="#94a3b8"/>
    <path d="M58 118 L112 118 L138 148" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M74 116 L68 82 L44 76" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="44" cy="76" r="8" fill="#f97316"/>
    <path d="M46 60 Q64 56 76 72 M71 64 L77 73 L66 72" stroke="#f97316" stroke-width="2.2" fill="none"/>
  `,
  curl: `
    <!-- Standing Curl -->
    <circle cx="95" cy="52" r="10" fill="#94a3b8"/>
    <path d="M95 64 L95 112 L84 156 M95 112 L106 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M95 70 L95 96 L124 84" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="120" y="76" width="14" height="10" rx="3" fill="#f97316"/>
    <path d="M136 108 Q144 92 132 76 M128 83 L131 74 L138 80" stroke="#f97316" stroke-width="2.3" fill="none"/>
  `,
  incline_curl: `
    <!-- Incline Bench Curl -->
    <path d="M50 138 L88 86 L96 92 L58 144 Z" fill="#475569"/>
    <rect x="86" y="128" width="48" height="10" rx="3" fill="#475569"/>
    <circle cx="80" cy="74" r="10" fill="#94a3b8"/>
    <path d="M84 86 L96 124 L130 148" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M84 88 L70 116 L92 114" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="88" y="108" width="14" height="10" rx="3" fill="#f97316"/>
    <path d="M110 114 Q114 98 102 88" stroke="#f97316" stroke-width="2.2" fill="none"/>
  `,
  preacher_curl: `
    <!-- Preacher Bench Curl -->
    <path d="M88 94 L126 126 L118 134 L82 102 Z" fill="#475569"/>
    <rect x="64" y="128" width="52" height="8" rx="3" fill="#475569"/>
    <circle cx="72" cy="72" r="10" fill="#94a3b8"/>
    <path d="M74 84 L74 126 L98 152" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M78 86 L108 114 L128 84" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="122" y="76" width="14" height="10" rx="3" fill="#f97316"/>
    <path d="M142 106 Q148 92 138 78" stroke="#f97316" stroke-width="2.2" fill="none"/>
  `,
  squat: `
    <!-- Barbell Squat -->
    <circle cx="96" cy="54" r="10" fill="#94a3b8"/>
    <path d="M92 66 L76 106 L108 124 L94 156" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M88 70 L78 58" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <line x1="50" y1="60" x2="118" y2="60" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="54" cy="60" r="13" fill="#f97316" opacity="0.9"/>
    <circle cx="114" cy="60" r="13" fill="#f97316" opacity="0.9"/>
    <path d="M146 66 L146 112 M140 73 L146 64 L152 73" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  deadlift: `
    <!-- Barbell Deadlift -->
    <circle cx="118" cy="66" r="10" fill="#94a3b8"/>
    <path d="M112 76 L74 106 L88 154" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M104 82 L104 134" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="68" y1="138" x2="140" y2="138" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="72" cy="138" r="16" fill="#f97316" opacity="0.9"/>
    <circle cx="136" cy="138" r="16" fill="#f97316" opacity="0.9"/>
    <path d="M162 128 L162 80 M156 87 L162 78 L168 87" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  split_squat: `
    <!-- Bulgarian Split Squat -->
    <rect x="34" y="122" width="38" height="10" rx="3" fill="#475569"/>
    <rect x="48" y="132" width="8" height="26" rx="2" fill="#334155"/>
    <circle cx="102" cy="54" r="10" fill="#94a3b8"/>
    <path d="M100 66 L96 106 L124 120 L122 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M96 106 L64 120" stroke="#94a3b8" stroke-width="8" stroke-linecap="round"/>
    <path d="M100 72 L96 108" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <rect x="86" y="106" width="18" height="9" rx="3" fill="#f97316"/>
    <path d="M150 66 L150 108 M144 73 L150 64 L156 73" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  leg_press: `
    <!-- 45-Degree Leg Press -->
    <path d="M36 140 L92 140 L146 66" stroke="#334155" stroke-width="8" stroke-linecap="round" fill="none"/>
    <rect x="116" y="44" width="12" height="44" rx="3" transform="rotate(-35 122 66)" fill="#f97316"/>
    <circle cx="52" cy="96" r="10" fill="#94a3b8"/>
    <path d="M58 106 L74 130 L102 104 L120 74" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M132 42 L152 24 M144 24 L154 22 L152 32" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  leg_curl: `
    <!-- Seated/Lying Leg Curl -->
    <rect x="44" y="114" width="82" height="10" rx="3" fill="#475569"/>
    <rect x="52" y="124" width="8" height="34" rx="2" fill="#334155"/>
    <rect x="114" y="124" width="8" height="34" rx="2" fill="#334155"/>
    <circle cx="56" cy="70" r="10" fill="#94a3b8"/>
    <path d="M60 82 L64 114 L108 114 L102 148" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="96" cy="142" r="7" fill="#f97316"/>
    <path d="M136 144 Q138 124 124 114" stroke="#f97316" stroke-width="2.5" fill="none"/>
  `,
  leg_extension: `
    <!-- Leg Extension -->
    <rect x="52" y="114" width="54" height="10" rx="3" fill="#475569"/>
    <rect x="56" y="72" width="10" height="44" rx="3" fill="#334155"/>
    <circle cx="68" cy="64" r="10" fill="#94a3b8"/>
    <path d="M68 76 L68 112 L106 112 L144 108" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="138" cy="114" r="7" fill="#f97316"/>
    <path d="M134 140 Q148 130 148 112 M143 118 L148 110 L153 118" stroke="#f97316" stroke-width="2.5" fill="none"/>
  `,
  calf_raise: `
    <!-- Calf Raise -->
    <rect x="66" y="148" width="58" height="10" rx="2" fill="#475569"/>
    <circle cx="95" cy="46" r="10" fill="#94a3b8"/>
    <path d="M95 58 L95 104 L95 144" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <rect x="82" y="140" width="26" height="8" rx="3" fill="#f97316"/>
    <path d="M134 146 L134 112 M128 119 L134 110 L140 119" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  hip_thrust: `
    <!-- Barbell Hip Thrust -->
    <rect x="28" y="106" width="38" height="52" rx="4" fill="#334155"/>
    <circle cx="48" cy="84" r="10" fill="#94a3b8"/>
    <path d="M58 94 L98 106 L126 118 L126 154" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="96" cy="96" r="14" fill="#f97316" opacity="0.9"/>
    <path d="M96 74 L96 50 M90 57 L96 48 L102 57" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  `,
  shrugs: `
    <!-- Barbell Shrugs -->
    <circle cx="95" cy="52" r="10" fill="#94a3b8"/>
    <path d="M95 64 L95 112 L84 156 M95 112 L106 156" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" fill="none"/>
    <path d="M82 66 L76 108 M108 66 L114 108" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <line x1="62" y1="110" x2="128" y2="110" stroke="#94a3b8" stroke-width="4"/>
    <circle cx="64" cy="110" r="11" fill="#f97316"/>
    <circle cx="126" cy="110" r="11" fill="#f97316"/>
    <path d="M62 70 L62 52 M57 58 L62 50 L67 58" stroke="#f97316" stroke-width="2.2" fill="none"/>
    <path d="M128 70 L128 52 M123 58 L128 50 L133 58" stroke="#f97316" stroke-width="2.2" fill="none"/>
  `,
  core_hanging: `
    <!-- Hanging Leg Raise -->
    <line x1="48" y1="30" x2="142" y2="30" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
    <circle cx="95" cy="62" r="10" fill="#94a3b8"/>
    <path d="M95 74 L95 106 L138 100" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M95 76 L76 32 M95 76 L114 32" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <path d="M132 138 Q152 122 142 104" stroke="#f97316" stroke-width="2.5" fill="none"/>
  `,
  cable_crunch: `
    <!-- Kneeling Cable Crunch -->
    <rect x="34" y="24" width="10" height="136" rx="2" fill="#334155"/>
    <circle cx="96" cy="94" r="10" fill="#94a3b8"/>
    <path d="M104 102 L120 132 L120 152 L92 152" stroke="#cbd5e1" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M100 100 L86 80" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round"/>
    <line x1="44" y1="32" x2="86" y2="80" stroke="#94a3b8" stroke-width="2.5"/>
    <circle cx="86" cy="80" r="5" fill="#f97316"/>
    <path d="M74 114 Q84 134 102 134" stroke="#f97316" stroke-width="2.5" fill="none"/>
  `,
};

// Anatomical body mini-map highlights (x=200..308, y=20..165)
const MUSCLE_HIGHLIGHTS = {
  chest: `<ellipse cx="246" cy="64" rx="10" ry="6" fill="#f97316"/><ellipse cx="268" cy="64" rx="10" ry="6" fill="#f97316"/>`,
  back: `<path d="M240 58 L257 84 L274 58 L266 54 L257 62 L248 54 Z" fill="#f97316"/>`,
  shoulders: `<circle cx="234" cy="60" r="7" fill="#f97316"/><circle cx="280" cy="60" r="7" fill="#f97316"/>`,
  triceps: `<rect x="229" y="68" width="7" height="18" rx="3" fill="#f97316"/><rect x="278" y="68" width="7" height="18" rx="3" fill="#f97316"/>`,
  arms: `<ellipse cx="233" cy="76" rx="5" ry="9" fill="#f97316"/><ellipse cx="281" cy="76" rx="5" ry="9" fill="#f97316"/>`,
  quads: `<ellipse cx="247" cy="116" rx="7" ry="16" fill="#f97316"/><ellipse cx="267" cy="116" rx="7" ry="16" fill="#f97316"/>`,
  hamstrings: `<ellipse cx="247" cy="118" rx="6.5" ry="15" fill="#f97316"/><ellipse cx="267" cy="118" rx="6.5" ry="15" fill="#f97316"/>`,
  glutes: `<ellipse cx="248" cy="96" rx="8.5" ry="8" fill="#f97316"/><ellipse cx="266" cy="96" rx="8.5" ry="8" fill="#f97316"/>`,
  calves: `<ellipse cx="247" cy="144" rx="5" ry="11" fill="#f97316"/><ellipse cx="267" cy="144" rx="5" ry="11" fill="#f97316"/>`,
  core: `<rect x="249" y="72" width="16" height="24" rx="4" fill="#f97316"/>`,
};

const EXERCISES = [
  { slug: "bench-press", title: "Bench Press", muscle: "chest", pose: "bench", tag: "Chest · Barbell" },
  { slug: "pull-ups", title: "Pull-ups", muscle: "back", pose: "pullups", tag: "Lats · Bodyweight" },
  { slug: "incline-press", title: "Incline Press", muscle: "chest", pose: "incline_bench", tag: "Upper Chest · DB" },
  { slug: "single-arm-row", title: "Single-Arm Row", muscle: "back", pose: "single_arm_row", tag: "Lats & Mid-Back" },
  { slug: "lateral-raise", title: "Lateral Raise", muscle: "shoulders", pose: "lateral_raise", tag: "Side Delts · DB" },
  { slug: "tricep-extension", title: "Tricep Extension", muscle: "triceps", pose: "tricep_pushdown", tag: "Triceps · Cable" },
  { slug: "dumbbell-curl", title: "Dumbbell Curl", muscle: "arms", pose: "curl", tag: "Biceps · DB" },
  { slug: "squat", title: "Barbell Squat", muscle: "quads", pose: "squat", tag: "Quads & Glutes" },
  { slug: "romanian-deadlift", title: "Romanian Deadlift", muscle: "hamstrings", pose: "deadlift", tag: "Hamstrings · Hinge" },
  { slug: "bulgarian-split-squat", title: "Bulgarian Split Squat", muscle: "quads", pose: "split_squat", tag: "Quads · Unilateral" },
  { slug: "leg-curl", title: "Leg Curl", muscle: "hamstrings", pose: "leg_curl", tag: "Hamstrings · Machine" },
  { slug: "leg-extension", title: "Leg Extension", muscle: "quads", pose: "leg_extension", tag: "Quads · Isolation" },
  { slug: "calf-raise", title: "Calf Raise", muscle: "calves", pose: "calf_raise", tag: "Gastrocnemius" },
  { slug: "overhead-press", title: "Overhead Press", muscle: "shoulders", pose: "ohp", tag: "Delts · Barbell" },
  { slug: "barbell-row", title: "Barbell Row", muscle: "back", pose: "barbell_row", tag: "Mid-Back & Rhomboids" },
  { slug: "close-grip-bench-press", title: "Close-Grip Bench", muscle: "triceps", pose: "bench", tag: "Triceps · Barbell" },
  { slug: "lat-pulldown", title: "Lat Pulldown", muscle: "back", pose: "lat_pulldown", tag: "Lats · Cable" },
  { slug: "dips", title: "Dips", muscle: "chest", pose: "dips", tag: "Lower Chest & Tri" },
  { slug: "rear-delt-fly", title: "Rear Delt Fly", muscle: "shoulders", pose: "lateral_raise", tag: "Rear Delts" },
  { slug: "hammer-curls", title: "Hammer Curls", muscle: "arms", pose: "curl", tag: "Brachialis & Forearm" },
  { slug: "deadlift", title: "Deadlift", muscle: "back", pose: "deadlift", tag: "Posterior Chain" },
  { slug: "front-squat", title: "Front Squat", muscle: "quads", pose: "squat", tag: "Quads & Core" },
  { slug: "leg-press", title: "Leg Press", muscle: "quads", pose: "leg_press", tag: "Quads · Machine" },
  { slug: "cable-fly", title: "Cable Fly", muscle: "chest", pose: "cable_fly", tag: "Chest · Cable" },
  { slug: "face-pull", title: "Face Pull", muscle: "shoulders", pose: "face_pull", tag: "Rear Delts & Traps" },
  { slug: "hanging-leg-raise", title: "Hanging Leg Raise", muscle: "core", pose: "core_hanging", tag: "Abs & Core" },
  { slug: "overhead-cable-tricep-extension", title: "Overhead Cable Tri", muscle: "triceps", pose: "tricep_overhead", tag: "Triceps Long Head" },
  { slug: "seated-cable-row", title: "Seated Cable Row", muscle: "back", pose: "seated_row", tag: "Mid-Back & Lats" },
  { slug: "barbell-shrugs", title: "Barbell Shrugs", muscle: "back", pose: "shrugs", tag: "Upper Traps" },
  { slug: "incline-dumbbell-curl", title: "Incline DB Curl", muscle: "arms", pose: "incline_curl", tag: "Biceps Long Head" },
  { slug: "seated-dumbbell-shoulder-press", title: "Seated DB Press", muscle: "shoulders", pose: "ohp", tag: "Front & Side Delts" },
  { slug: "cable-lateral-raise", title: "Cable Lateral Raise", muscle: "shoulders", pose: "lateral_raise", tag: "Side Delts · Cable" },
  { slug: "skull-crushers", title: "Skull Crushers", muscle: "triceps", pose: "skull_crusher", tag: "All 3 Tricep Heads" },
  { slug: "preacher-curl", title: "Preacher Curl", muscle: "arms", pose: "preacher_curl", tag: "Biceps Short Head" },
  { slug: "cable-crunch", title: "Cable Crunch", muscle: "core", pose: "cable_crunch", tag: "Rectus Abdominis" },
  { slug: "barbell-hip-thrust", title: "Barbell Hip Thrust", muscle: "glutes", pose: "hip_thrust", tag: "Gluteus Maximus" },
  { slug: "seated-calf-raise", title: "Seated Calf Raise", muscle: "calves", pose: "calf_raise", tag: "Soleus Emphasis" },
];

for (const ex of EXERCISES) {
  const poseSvg = POSES[ex.pose] || POSES.bench;
  const muscleSvg = MUSCLE_HIGHLIGHTS[ex.muscle] || MUSCLE_HIGHLIGHTS.chest;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 190" fill="none">
  <rect width="320" height="190" rx="14" fill="#13151a"/>
  <rect x="1" y="1" width="318" height="188" rx="13" stroke="#262a34" stroke-width="2"/>
  <line x1="194" y1="16" x2="194" y2="174" stroke="#242833" stroke-width="1.5" stroke-dasharray="4 4"/>
  <!-- Left: Exercise Biomechanics -->
  <g>${poseSvg}</g>
  <!-- Right: Target Muscle Anatomy Map -->
  <g>
    <circle cx="257" cy="36" r="10" fill="#334155"/>
    <path d="M238 52 C245 48 269 48 276 52 L274 92 L240 92 Z" fill="#242833"/>
    <rect x="228" y="54" width="9" height="44" rx="4" fill="#242833"/>
    <rect x="277" y="54" width="9" height="44" rx="4" fill="#242833"/>
    <rect x="241" y="94" width="13" height="62" rx="6" fill="#242833"/>
    <rect x="260" y="94" width="13" height="62" rx="6" fill="#242833"/>
    ${muscleSvg}
  </g>
  <!-- Label Chip -->
  <rect x="204" y="162" width="106" height="20" rx="6" fill="#191c23" stroke="#2d3340"/>
  <text x="257" y="175" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="9.5" font-weight="600" fill="#f97316">${ex.tag.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</text>
</svg>`;

  fs.writeFileSync(path.join(OUT_DIR, `${ex.slug}.svg`), svg, "utf8");
}

console.log(`Generated ${EXERCISES.length} exercise illustrations in public/exercises/`);
