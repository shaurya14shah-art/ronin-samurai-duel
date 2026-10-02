import { Archetype, Ingot, QuenchMedium, TEMPER_COLOURS, GUARDS, GRIPS, POMMELS, Part } from '../data/ForgeData';
import { Grades, createInitialProfile, defaultName, quenchById } from '../engine/ForgeEngine';

export interface RunState {
  arch: Archetype | null;
  order: string | null;
  ingots: string[];
  profile: number[];
  grades: Grades;
  overheat: boolean;
  layers: number;
  medium: string;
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
  profile: createInitialProfile(),
  grades: { heat: 0, hammer: 0, fold: 0, quench: 0, temper: 0, grind: 0 },
  overheat: false,
  layers: 0,
  medium: "water",
  temperIndex: 2,
  parts: { guard: "tsuba", grip: "ito", pommel: "kashira" },
  balance: 0,
  name: "",
});

export const STEPS = [
  { phase: "blueprint" as const, label: "Blueprint", kanji: "図" },
  { phase: "alloy" as const, label: "Alloy", kanji: "鋼" },
  { phase: "heat" as const, label: "Heat", kanji: "火" },
  { phase: "hammer" as const, label: "Hammer", kanji: "鎚" },
  { phase: "fold" as const, label: "Fold", kanji: "折" },
  { phase: "quench" as const, label: "Quench", kanji: "淬" },
  { phase: "grind" as const, label: "Grind", kanji: "研" },
  { phase: "hilt" as const, label: "Hilt", kanji: "柄" },
  { phase: "reveal" as const, label: "Reveal", kanji: "成" },
] as const;

export type Phase = typeof STEPS[number]["phase"];

export interface RunStateWithDefaults extends RunState {
  arch: Archetype;
  order: string;
}