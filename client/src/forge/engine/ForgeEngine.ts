import { Archetype, INGOTS, Ingot, QUENCHES, QuenchMedium, TEMPER_COLOURS, GUARDS, GRIPS, POMMELS, Part } from '../data/ForgeData';

export interface Grades {
  heat: number;
  hammer: number;
  fold: number;
  quench: number;
  temper: number;
  grind: number;
}

export interface ProfilePoint {
  x: number;
  y: number;
}

export interface EvaluatedStats {
  stats: {
    cut: number;
    thrust: number;
    speed: number;
    poise: number;
    value: number;
  };
  rank: { code: string; colour: string };
  mastery: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function blendOf(ingotIds: string[]): { carbon: number; hardness: number; toughness: number; density: number } {
  const list = ingotIds.map(id => INGOTS.find(i => i.id === id)!).filter(Boolean);
  if (!list.length) return { carbon: 0.5, hardness: 0.5, toughness: 0.5, density: 0.5 };
  return {
    carbon: list.reduce((s, i) => s + i.carbon, 0) / list.length,
    hardness: list.reduce((s, i) => s + i.hardness, 0) / list.length,
    toughness: list.reduce((s, i) => s + i.toughness, 0) / list.length,
    density: list.reduce((s, i) => s + i.density, 0) / list.length,
  };
}

export function evaluate(
  arch: Archetype,
  ingots: Ingot[],
  quench: QuenchMedium,
  temperIndex: number,
  parts: { guard: string; grip: string; pommel: string },
  balance: number,
  grades: Grades,
  profile: number[],
  overheat: boolean
): EvaluatedStats {
  const blend = blendOf(ingots.map(i => i.id));
  
  let cut = arch.base.cut * (0.6 + blend.hardness * 0.6);
  let thrust = arch.base.thrust * (0.5 + blend.hardness * 0.7);
  let speed = arch.base.speed * (1.2 - blend.density * 0.5);
  let poise = arch.base.poise * (0.7 + blend.toughness * 0.5);

  cut *= 0.7 + grades.heat * 0.12 + grades.hammer * 0.1 + grades.fold * 0.08;
  thrust *= 0.7 + grades.heat * 0.1 + grades.hammer * 0.12;
  speed *= 0.8 + grades.hammer * 0.1 + grades.grind * 0.1;
  poise *= 0.7 + grades.fold * 0.15 + grades.grind * 0.08;

  const quenchMod = 0.85 + quench.harden * 0.3;
  cut *= quenchMod;
  thrust *= quenchMod;
  if (quench.severity > 0.7 && blend.toughness < 0.55) {
    cut *= 0.88;
    thrust *= 0.88;
  }

  const temper = TEMPER_COLOURS[clamp(temperIndex, 0, TEMPER_COLOURS.length - 1)];
  cut *= temper.edge;
  poise *= temper.tough;

  if (overheat) {
    cut *= 0.85;
    thrust *= 0.9;
    speed *= 1.05;
  }

  const guard = GUARDS.find(g => g.id === parts.guard);
  const grip = GRIPS.find(g => g.id === parts.grip);
  const pommel = POMMELS.find(g => g.id === parts.pommel);

  poise += (guard?.poise ?? 0) + (grip?.poise ?? 0) + (pommel?.poise ?? 0);
  speed += (grip?.gripMod ?? 0) * 0.5;

  const mass = arch.mass + ((guard?.mass ?? 0) + (grip?.mass ?? 0) + (pommel?.mass ?? 0)) / 1000;
  speed *= 1 / (1 + mass * 0.15);

  const profileBonus = profile.reduce((s, v) => s + (v - 1.34) * 0.004, 0);
  cut += profileBonus * 2;
  thrust += profileBonus * 1.5;

  const total = cut + thrust + speed + poise;
  const value = Math.round(total * 1.8 + mass * 120);

  let rankCode = "D";
  let rankColour = "#6b7280";
  if (total > 300) { rankCode = "S"; rankColour = "#ffd700"; }
  else if (total > 260) { rankCode = "A"; rankColour = "#e6c47a"; }
  else if (total > 220) { rankCode = "B"; rankColour = "#c4d8e0"; }
  else if (total > 180) { rankCode = "C"; rankColour = "#b8b8b8"; }

  return {
    stats: {
      cut: Math.round(cut),
      thrust: Math.round(thrust),
      speed: Math.round(speed),
      poise: Math.round(poise),
      value,
    },
    rank: { code: rankCode, colour: rankColour },
    mastery: Math.round(total * 0.8),
  };
}

const PROFILE_N = 18;
const RAW = 1.34;

export function createInitialProfile(): number[] {
  return Array(PROFILE_N).fill(RAW);
}

export function defaultName(arch: Archetype): string {
  const prefixes = ["Dawn's", "Midnight", "Winter's", "Storm", "Silent", "Old", "Iron", "Crimson"];
  const suffixes = ["Edge", "Fang", "Claw", "Tooth", "Breath", "Song", "Oath", "End"];
  return `${prefixes[Math.floor(Math.random() * prefixes.length)]} ${suffixes[Math.floor(Math.random() * suffixes.length)]}`;
}

export function profileToCurve(profile: number[], arch: Archetype) {
  const points: ProfilePoint[] = [];
  for (let i = 0; i < profile.length; i++) {
    const t = i / (profile.length - 1);
    points.push({ x: t * arch.bladeLen, y: profile[i] });
  }
  return points;
}

export function quenchById(id: string, list: QuenchMedium[]): QuenchMedium {
  return list.find(q => q.id === id) ?? list[1];
}