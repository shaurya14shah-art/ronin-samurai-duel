export type Family = "sword" | "axe" | "mace";
export type Tip = "kissaki" | "point" | "clip" | "spear" | "axe" | "hammer" | "beard";

export interface Archetype {
  id: string;
  name: string;
  kanji: string;
  family: Family;
  tagline: string;
  lore: string;
  twoHand: boolean;
  reach: number;
  bladeLen: number;
  width: number;
  sori: number;
  edge: "single" | "double";
  tip: Tip;
  fuller: boolean;
  base: { cut: number; thrust: number; speed: number; poise: number };
  mass: number;
  heat: { lo: number; hi: number; heats: number; strikes: number };
  folds: number;
  temper: number;
  quench: string;
  difficulty: number;
  tier: number;
}

export const ARCHETYPES: Archetype[] = [
  {
    id: "katana",
    name: "Katana",
    kanji: "打刀",
    family: "sword",
    tagline: "Differential clay temper · single living edge",
    lore: "Folded and differentially hardened. The hamon is the smith's signature written in crystal.",
    twoHand: false,
    reach: 100,
    bladeLen: 70,
    width: 3.1,
    sori: 2.2,
    edge: "single",
    tip: "kissaki",
    fuller: false,
    base: { cut: 76, thrust: 44, speed: 78, poise: 58 },
    mass: 1.05,
    heat: { lo: 1260, hi: 1340, heats: 4, strikes: 9 },
    folds: 4,
    temper: 3,
    quench: "water",
    difficulty: 3,
    tier: 2,
  },
  {
    id: "longsword",
    name: "Longsword",
    kanji: "長剣",
    family: "sword",
    tagline: "Double-edged · cross-hilted · half-sword capable",
    lore: "The knight's answer to plate. A stiff diamond of steel that thrives on the thrust.",
    twoHand: true,
    reach: 122,
    bladeLen: 92,
    width: 4.6,
    sori: 0.5,
    edge: "double",
    tip: "point",
    fuller: true,
    base: { cut: 68, thrust: 76, speed: 58, poise: 74 },
    mass: 1.55,
    heat: { lo: 1230, hi: 1310, heats: 4, strikes: 10 },
    folds: 3,
    temper: 2,
    quench: "oil",
    difficulty: 3,
    tier: 2,
  },
  {
    id: "nodachi",
    name: "Ōdachi",
    kanji: "大太刀",
    family: "sword",
    tagline: "Great field blade · two hands, no mercy",
    lore: "Too long for the duelist, perfect for the horse-archer's downward sweep.",
    twoHand: true,
    reach: 152,
    bladeLen: 118,
    width: 3.6,
    sori: 4.0,
    edge: "single",
    tip: "kissaki",
    fuller: false,
    base: { cut: 94, thrust: 38, speed: 42, poise: 82 },
    mass: 2.1,
    heat: { lo: 1270, hi: 1350, heats: 5, strikes: 11 },
    folds: 5,
    temper: 3,
    quench: "water",
    difficulty: 5,
    tier: 4,
  },
  {
    id: "wakizashi",
    name: "Wakizashi",
    kanji: "脇差",
    family: "sword",
    tagline: "Companion blade · lightning in the off hand",
    lore: "Short enough to draw from a kneeling start, sharp enough to end a debate.",
    twoHand: false,
    reach: 68,
    bladeLen: 46,
    width: 2.9,
    sori: 1.3,
    edge: "single",
    tip: "kissaki",
    fuller: false,
    base: { cut: 60, thrust: 40, speed: 94, poise: 40 },
    mass: 0.6,
    heat: { lo: 1260, hi: 1340, heats: 3, strikes: 8 },
    folds: 3,
    temper: 3,
    quench: "water",
    difficulty: 2,
    tier: 1,
  },
];

export interface Ingot {
  id: string;
  name: string;
  kanji: string;
  hardness: number;
  toughness: number;
  density: number;
  carbon: number;
  colour: string;
  grain: string;
  rarity: number;
  blurb: string;
}

export const INGOTS: Ingot[] = [
  {
    id: "tamahagane",
    name: "Tamahagane",
    kanji: "玉鋼",
    hardness: 0.72,
    toughness: 0.6,
    density: 0.58,
    carbon: 1.15,
    colour: "#b9bcc0",
    grain: "bright, tight",
    rarity: 3,
    blurb: "Tatara sponge steel. The classic cutting heart — brittle if left alone.",
  },
  {
    id: "meteoric_iron",
    name: "Sky Iron",
    kanji: "隕鉄",
    hardness: 0.94,
    toughness: 0.5,
    density: 0.8,
    carbon: 0.4,
    colour: "#dde2e6",
    grain: "Widmanstätten",
    rarity: 5,
    blurb: "Fallen, not mined. Nickel-rich, cold to the touch, utterly stubborn.",
  },
  {
    id: "wootz",
    name: "Wootz Cake",
    kanji: "烏茲鋼",
    hardness: 0.88,
    toughness: 0.44,
    density: 0.62,
    carbon: 1.6,
    colour: "#cfd4d8",
    grain: "watered, crystalline",
    rarity: 5,
    blurb: "Crucible cakes from the Indus. Terrifyingly hard, terrifyingly proud.",
  },
  {
    id: "nickel_steel",
    name: "Nickel Steel",
    kanji: "鎳鋼",
    hardness: 0.6,
    toughness: 0.8,
    density: 0.66,
    carbon: 0.8,
    colour: "#aeb6bd",
    grain: "even, pale",
    rarity: 2,
    blurb: "Dull grey, dreadfully reliable. Absorbs punishment.",
  },
  {
    id: "crucible",
    name: "Crucible Homogeneous",
    kanji: "坩堝鋼",
    hardness: 0.66,
    toughness: 0.68,
    density: 0.6,
    carbon: 0.95,
    colour: "#b4b9be",
    grain: "utterly even",
    rarity: 3,
    blurb: "No folds needed. Perfectly mixed. Perfectly boring. Perfectly good.",
  },
  {
    id: "river_steel",
    name: "River-Sand Steel",
    kanji: "川砂鋼",
    hardness: 0.55,
    toughness: 0.74,
    density: 0.52,
    carbon: 0.7,
    colour: "#a8abae",
    grain: "gritty, layered",
    rarity: 1,
    blurb: "Panned from a mountain stream. Impure, but it takes a fold beautifully.",
  },
];

export interface QuenchMedium {
  id: string;
  name: string;
  kanji: string;
  severity: number;
  harden: number;
  crackRisk: number;
  colour: string;
  blurb: string;
}

export const QUENCHES: QuenchMedium[] = [
  {
    id: "brine",
    name: "Brine Bath",
    kanji: "塩水",
    severity: 1.0,
    harden: 0.95,
    crackRisk: 0.8,
    colour: "#5f7d86",
    blurb: "Salt water bites hardest. Maximum hardness, maximum chance of a shatter.",
  },
  {
    id: "water",
    name: "Spring Water",
    kanji: "清水",
    severity: 0.78,
    harden: 0.82,
    crackRisk: 0.5,
    colour: "#4f6f8a",
    blurb: "The traditional choice. Fierce on the edge, kinder than brine.",
  },
  {
    id: "oil",
    name: "Linseed Oil",
    kanji: "油",
    severity: 0.45,
    harden: 0.66,
    crackRisk: 0.16,
    colour: "#7d5a24",
    blurb: "Slower, safer, more forgiving. Great for long or thin sections.",
  },
];

export const TEMPER_COLOURS = [
  { name: "Pale Straw", temp: 200, css: "#e6d99a", benefit: "glass-hard edge", edge: 1.15, tough: 0.7 },
  { name: "Straw Gold", temp: 230, css: "#dcb964", benefit: "sharp & durable", edge: 1.08, tough: 0.85 },
  { name: "Bronze Brown", temp: 260, css: "#b07a44", benefit: "balanced spring", edge: 0.98, tough: 1.0 },
  { name: "Purple Blue", temp: 290, css: "#7a5f92", benefit: "springy, flexes", edge: 0.9, tough: 1.12 },
  { name: "Slate Blue", temp: 320, css: "#4f6a8c", benefit: "near-unbreakable", edge: 0.78, tough: 1.24 },
];

export interface Part {
  id: string;
  name: string;
  shape: string;
  mass: number;
  poise: number;
  gripMod: number;
  colour: string;
  accent: string;
  blurb: string;
}

export const GUARDS: Part[] = [
  { id: "tsuba", name: "Iron Tsuba", shape: "disc", mass: 120, poise: 8, gripMod: 0, colour: "#3a352f", accent: "#c8a05a", blurb: "A flat guard. Hand protection without weight penalty." },
  { id: "cross", name: "Crossguard", shape: "cross", mass: 160, poise: 12, gripMod: 1, colour: "#4a423a", accent: "#d8b56a", blurb: "Classic straight bars. Catches and controls a bind." },
  { id: "swept", name: "Swept Hilt", shape: "swept", mass: 220, poise: 18, gripMod: 2, colour: "#8a7a4a", accent: "#f0d692", blurb: "Rings and bars. Heavy, ornate, superb hand cover." },
  { id: "shell", name: "Shell Guard", shape: "shell", mass: 190, poise: 15, gripMod: 1, colour: "#6a5f4a", accent: "#e0c68a", blurb: "Two plates cupping the hand. Excellent for the thrust." },
  { id: "bar", name: "Simple Bar", shape: "bar", mass: 90, poise: 5, gripMod: 0, colour: "#443c34", accent: "#b99a63", blurb: "Minimal. Saves weight for the blade where it matters." },
];

export const GRIPS: Part[] = [
  { id: "ito", name: "Silk Ito Wrap", shape: "ito", mass: 70, poise: 6, gripMod: 3, colour: "#1d1a17", accent: "#c2a05a", blurb: "Diamond-wrapped ray skin and silk. Positive grip, every angle." },
  { id: "leather", name: "Oxblood Leather", shape: "leather", mass: 85, poise: 7, gripMod: 2, colour: "#5c2418", accent: "#a06a4a", blurb: "Corded leather over wood. Warm, damp-proof, dependable." },
  { id: "wire", name: "Wire-Wound", shape: "wire", mass: 95, poise: 9, gripMod: 3, colour: "#7a7468", accent: "#d6cfae", blurb: "Twisted iron wire. Thumb knows exactly where it is." },
  { id: "cord", name: "Crimson Cord", shape: "cord", mass: 60, poise: 4, gripMod: 2, colour: "#7d1f1a", accent: "#e0a8a0", blurb: "Bare wood and dyed cord. Light, quick, wears fast." },
  { id: "raw", name: "Raw Octagonal", shape: "raw", mass: 50, poise: 3, gripMod: 1, colour: "#4a3a28", accent: "#a88a5e", blurb: "A shaved length of honoki. Pure, honest, unglamorous." },
];

export const POMMELS: Part[] = [
  { id: "kashira", name: "Horn Kashira", shape: "kashira", mass: 40, poise: 3, gripMod: 1, colour: "#2a2320", accent: "#c8a05a", blurb: "Almost nothing. Keeps the point of balance far forward." },
  { id: "disc", name: "Iron Disc", shape: "disc", mass: 140, poise: 10, gripMod: 2, colour: "#3d3833", accent: "#b0a89a", blurb: "A standard weighted pommel. Pulls the balance back into the hand." },
  { id: "wheel", name: "Wheel Pommel", shape: "wheel", mass: 190, poise: 14, gripMod: 2, colour: "#4a423a", accent: "#e0c68a", blurb: "Spoked counterweight. The pivot for a two-handed fight." },
  { id: "crown", name: "Gilt Crown", shape: "crown", mass: 230, poise: 17, gripMod: 3, colour: "#8a6a2a", accent: "#f6dd9c", blurb: "Gold over iron. Vanity that genuinely improves handling." },
  { id: "spike", name: "Spike Buttcap", shape: "spike", mass: 160, poise: 12, gripMod: 2, colour: "#40392f", accent: "#cfc6b4", blurb: "Doubles as a weapon when the blade is trapped." },
];

export const STEPS = [
  { phase: "blueprint", label: "Blueprint", kanji: "図" },
  { phase: "alloy", label: "Alloy", kanji: "鋼" },
  { phase: "heat", label: "Heat", kanji: "火" },
  { phase: "hammer", label: "Hammer", kanji: "鎚" },
  { phase: "fold", label: "Fold", kanji: "折" },
  { phase: "quench", label: "Quench", kanji: "淬" },
  { phase: "grind", label: "Grind", kanji: "研" },
  { phase: "hilt", label: "Hilt", kanji: "柄" },
  { phase: "reveal", label: "Reveal", kanji: "成" },
] as const;

export type Phase = typeof STEPS[number]["phase"];