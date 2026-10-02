import { Archetype, Ingot, QuenchMedium } from "./data";
import { Grades } from "./engine";

export type Phase =
  | "title"
  | "blueprint"
  | "alloy"
  | "heat"
  | "hammer"
  | "fold"
  | "quench"
  | "grind"
  | "hilt"
  | "reveal";

export interface RunState {
  arch: Archetype | null;
  order: string | null;
  ingots: string[];
  grades: Grades;
  profile: number[];
  overheat: boolean;
  layers: number;
  medium: string | null;
  temperIndex: number;
  parts: { guard: string; grip: string; pommel: string };
  balance: number;
  name: string;
}

export interface Logged {
  id: string;
  name: string;
  arch: string;
  rank: string;
  mastery: number;
  value: number;
  colour: string;
}

export const initialRun = (): RunState => ({
  arch: null,
  order: null,
  ingots: [],
  grades: { heat: 0, hammer: 0, fold: 0, quench: 0, temper: 0, grind: 0 },
  profile: [],
  overheat: false,
  layers: 1,
  medium: null,
  temperIndex: 2,
  parts: { guard: "cross", grip: "leather", pommel: "disc" },
  balance: 0.5,
  name: "",
});

/** frames a blade/head so it fills the forging viewport */
export const billetArch = (a: Archetype): Archetype => ({ ...a, reach: a.bladeLen + 4 });

export const ingotById = (id: string, list: Ingot[]) => list.find((i) => i.id === id)!;
export const quenchById = (id: string | null, list: QuenchMedium[]) =>
  list.find((q) => q.id === id) ?? list[1];

export const STEPS: { phase: Phase; label: string; kanji: string }[] = [
  { phase: "blueprint", label: "Pattern", kanji: "図" },
  { phase: "alloy", label: "Charge", kanji: "鋼" },
  { phase: "heat", label: "Fire", kanji: "火" },
  { phase: "hammer", label: "Draw", kanji: "鍛" },
  { phase: "fold", label: "Weld", kanji: "折" },
  { phase: "quench", label: "Quench", kanji: "水" },
  { phase: "grind", label: "Grind", kanji: "研" },
  { phase: "hilt", label: "Mount", kanji: "拵" },
  { phase: "reveal", label: "Reveal", kanji: "成" },
];
