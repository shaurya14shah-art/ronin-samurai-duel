import {
  Archetype,
  GUARDS,
  GRIPS,
  Ingot,
  Part,
  POMMELS,
  QuenchMedium,
  TEMPER_COLOURS,
} from "./data";

export interface Grades {
  heat: number; // 0..1 how well the billet was drawn at forging heat
  hammer: number; // 0..1 profile fidelity
  fold: number; // 0..1 weld/fold discipline
  quench: number; // 0..1 hardening
  temper: number; // 0..1 temper accuracy
  grind: number; // 0..1 edge geometry
}

export const GRADE_LABELS: { key: keyof Grades; label: string; note: string }[] = [
  { key: "heat", label: "Forging Heat", note: "Grain refinement" },
  { key: "hammer", label: "Drawing Out", note: "Profile fidelity" },
  { key: "fold", label: "Weld & Fold", note: "Purity" },
  { key: "quench", label: "Hardening", note: "Martensite formed" },
  { key: "temper", label: "Temper", note: "Toughness balance" },
  { key: "grind", label: "Grind", note: "Edge geometry" },
];

export const emptyGrades = (): Grades => ({
  heat: 0,
  hammer: 0,
  fold: 0,
  quench: 0,
  temper: 0,
  grind: 0,
});

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function blendOf(list: Ingot[]) {
  const n = Math.max(1, list.length);
  const avg = (k: keyof Ingot) =>
    list.reduce((s, i) => s + (i[k] as number), 0) / n;
  return {
    hardness: clamp(avg("hardness")),
    toughness: clamp(avg("toughness")),
    density: clamp(avg("density")),
    carbon: avg("carbon"),
    rarity: avg("rarity"),
  };
}

/** carbon sweet spot curve — 0.75% to 1.15% is ideal for a blade */
function carbonFactor(c: number) {
  if (c < 0.5) return lerp(0.55, 1.0, clamp((c - 0.1) / 0.4));
  if (c <= 1.15) return 1.0 + 0.06 * (1 - Math.abs(c - 0.95) / 0.2);
  return lerp(1.0, 0.62, clamp((c - 1.15) / 0.85));
}

export interface Stats {
  cut: number;
  thrust: number;
  speed: number;
  poise: number;
  reach: number;
  mass: number;
  durability: number;
  keen: number;
  handling: number;
  pob: number; // cm from guard
  value: number;
}

export interface Evaluation {
  stats: Stats;
  mastery: number; // 0..1 overall craft
  rank: { code: string; title: string; colour: string };
  tags: { text: string; good: boolean }[];
  hamon: number; // 0..1 visual quality of hamon
  grades: Grades;
}

const RANKS: { min: number; code: string; title: string; colour: string }[] = [
  { min: 0.95, code: "S+", title: "Legendary", colour: "#ffd479" },
  { min: 0.86, code: "S", title: "Masterwork", colour: "#ffb45c" },
  { min: 0.74, code: "A", title: "Superior", colour: "#ff9a4d" },
  { min: 0.6, code: "B", title: "Sound", colour: "#d8b98a" },
  { min: 0.44, code: "C", title: "Serviceable", colour: "#a89070" },
  { min: 0.26, code: "D", title: "Crude", colour: "#8a7a68" },
  { min: -1, code: "F", title: "Slag", colour: "#6b6058" },
];

export function evaluate(
  arch: Archetype,
  ingots: Ingot[],
  medium: QuenchMedium,
  temperIndex: number,
  parts: { guard: string; grip: string; pommel: string },
  balance: number,
  grades: Grades,
  profile: number[],
  overheat: boolean,
): Evaluation {
  const b = blendOf(ingots);
  const guard = GUARDS.find((g) => g.id === parts.guard) ?? GUARDS[0];
  const grip = GRIPS.find((g) => g.id === parts.grip) ?? GRIPS[0];
  const pommel = POMMELS.find((g) => g.id === parts.pommel) ?? POMMELS[0];

  // --- how close the drawn profile came to the ideal taper -------------
  const thickness = profile.length ? profile.reduce((s, v) => s + v, 0) / profile.length : 1;
  const uneven = profile.length
    ? profile.reduce((s, v) => s + Math.abs(v - 1), 0) / profile.length
    : 0;

  const cFac = carbonFactor(b.carbon);
  const idealTemper = TEMPER_COLOURS[arch.temper];
  const temperDelta = Math.abs(temperIndex - arch.temper);

  // forge quality aggregate (heat+hammer are the smith's hands)
  const mastery =
    0.24 * clamp(grades.hammer) +
    0.17 * clamp(grades.heat) +
    0.13 * clamp(grades.fold) +
    0.15 * clamp(grades.quench) +
    0.14 * clamp(grades.temper) +
    0.17 * clamp(grades.grind);

  // mass ------------------------------------------------------------------
  const bladeMass = arch.mass * lerp(0.82, 1.28, clamp((thickness - 0.85) / 0.6)) * lerp(0.9, 1.15, b.density);
  const massKg = bladeMass + (guard.mass + grip.mass + pommel.mass) / 1000;
  const massRatio = massKg / arch.mass;

  // balance ---------------------------------------------------------------
  const pob = clamp(
    4 + arch.bladeLen * 0.28 - balance * (arch.bladeLen * 0.34) + (pommel.mass - 120) / 28,
    -1,
    arch.bladeLen * 0.45,
  );

  // stats -----------------------------------------------------------------
  const cutW = arch.base.cut / (arch.base.cut + arch.base.thrust || 1);
  const edgeFac = lerp(idealTemper.edge, temperIndex === temperDelta ? idealTemper.edge : TEMPER_COLOURS[temperIndex].edge, 1);
  const keen = clamp(
    0.28 + 0.34 * grades.grind + 0.22 * b.hardness * cFac + 0.16 * edgeFac,
    0.1,
    1.25,
  );

  const durability = clamp(
    22 +
      40 * (0.45 * b.toughness + 0.3 * grades.fold + 0.25 * grades.heat) +
      26 * idealTemper.tough * (1 - temperDelta * 0.16) -
      (overheat ? 22 : 0) -
      uneven * 34,
    5,
    100,
  );

  const handling = clamp(
    arch.base.speed * 0.6 +
      24 * (1 - clamp((massRatio - 0.8) / 0.9)) +
      grip.gripMod * 2.4 +
      12 * (1 - Math.abs(pob - arch.bladeLen * 0.12) / (arch.bladeLen * 0.4)),
    5,
    100,
  );

  const speed = clamp(
    arch.base.speed * lerp(1.22, 0.74, clamp((massRatio - 0.7) / 0.9)) * (0.82 + 0.28 * grades.hammer) * (0.94 + grip.gripMod * 0.022),
    18,
    140,
  );

  const poise = clamp(
    arch.base.poise * (0.72 + 0.4 * b.toughness) + guard.poise * 1.5 + pommel.poise * 0.8,
    10,
    130,
  );

  const cut = clamp(arch.base.cut * (0.55 + 0.6 * cFac) * (0.72 + 0.46 * keen) * (0.86 + 0.28 * grades.quench), 5, 160);
  const thrust = clamp(arch.base.thrust * (0.66 + 0.42 * b.hardness) * (0.85 + 0.3 * grades.grind) * (0.9 + 0.2 * edgeFac), 5, 160);

  const dmg = cut * cutW + thrust * (1 - cutW);

  const value = Math.round(
    (dmg * 6 + speed * 3 + durability * 2.4 + poise * 1.6 + b.rarity * 40 + mastery * 420) *
      (0.8 + b.rarity * 0.08),
  );

  const rank = RANKS.find((r) => mastery >= r.min)!;

  // flavour tags ----------------------------------------------------------
  const tags: { text: string; good: boolean }[] = [];
  const push = (t: string, good: boolean) => tags.push({ text: t, good });
  if (mastery >= 0.86) push("Master's Signature", true);
  if (grades.heat > 0.9) push("Fine Grain", true);
  if (grades.hammer > 0.9) push("True Lines", true);
  if (grades.fold > 0.9) push("Pure Weld", true);
  if (grades.grind > 0.92) push("Razor Grind", true);
  if (grades.quench > 0.9 && medium.harden > 0.7) push("Full Martensite", true);
  if (overheat) push("Burnt Grain", false);
  if (grades.heat < 0.45) push("Chilled Blows", false);
  if (grades.hammer < 0.45) push("Wavering Spine", false);
  if (grades.fold < 0.5) push("Cold Shunts", false);
  if (grades.quench < 0.45) push("Incomplete Harden", false);
  if (temperDelta >= 2) push(temperIndex < arch.temper ? "Glass-Brittle Edge" : "Mushy Edge", false);
  if (grades.grind < 0.45) push("Saw-Tooth Bevel", false);
  if (thickness > 1.12) push("Overweight Billet", false);
  if (thickness < 0.9) push("Ground Too Thin", false);
  if (b.carbon > 1.5) push("High Carbon · Chippy", false);
  if (b.carbon < 0.4) push("Low Carbon · Soft", false);

  const hamon = clamp(grades.temper * 0.6 + grades.quench * 0.4);

  return {
    stats: {
      cut: Math.round(cut),
      thrust: Math.round(thrust),
      speed: Math.round(speed),
      poise: Math.round(poise),
      reach: Math.round(arch.reach),
      mass: massKg,
      durability: Math.round(durability),
      keen: Math.round(keen * 100),
      handling: Math.round(handling),
      pob: Math.round(pob * 10) / 10,
      value,
    },
    mastery,
    rank,
    tags,
    hamon,
    grades,
  };
}

/** letter grade for an individual minigame score */
export function letter(v: number) {
  if (v >= 0.94) return "PERFECT";
  if (v >= 0.82) return "EXCELLENT";
  if (v >= 0.68) return "GOOD";
  if (v >= 0.5) return "FAIR";
  if (v >= 0.3) return "POOR";
  return "FAILED";
}

export const GRADE_COLOUR: Record<string, string> = {
  PERFECT: "#ffd479",
  EXCELLENT: "#ffb45c",
  GOOD: "#e8d7b5",
  FAIR: "#b9a488",
  POOR: "#a86a4a",
  FAILED: "#9b4a3a",
};

export function findPart<T extends Part>(list: T[], id: string): T {
  return list.find((p) => p.id === id) ?? list[0];
}
