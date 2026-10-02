import { useEffect, useMemo, useState } from "react";
import { Archetype, INGOTS, QUENCHES } from "./data";

export function ForgeBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-20 overflow-hidden bg-[#070504]">
      {/* Radial warmth from the hearth furnace */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_68%,rgba(92,36,12,0.48),rgba(20,10,5,0.85)_55%,#050403_100%)]" />
      {/* Subtle forge timber post & lintel framing */}
      <svg className="absolute inset-0 h-full w-full opacity-20" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="hearthGlow" cx="50%" cy="80%" r="50%">
            <stop offset="0%" stopColor="#ff7a1a" stopOpacity="0.4" />
            <stop offset="60%" stopColor="#9a320c" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#050403" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="50%" cy="82%" rx="320" ry="160" fill="url(#hearthGlow)" />
        <line x1="8%" y1="0" x2="8%" y2="100%" stroke="#1c120c" strokeWidth="18" />
        <line x1="92%" y1="0" x2="92%" y2="100%" stroke="#1c120c" strokeWidth="18" />
        <line x1="0" y1="12%" x2="100%" y2="12%" stroke="#1c120c" strokeWidth="14" />
        <line x1="8%" y1="28%" x2="22%" y2="12%" stroke="#160e09" strokeWidth="8" />
        <line x1="92%" y1="28%" x2="78%" y2="12%" stroke="#160e09" strokeWidth="8" />
      </svg>
      {/* Animated bellows breathing glow */}
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#ff5e00]/14 via-[#b83800]/06 to-transparent anim-flicker" />
      {/* Dark vignette corners */}
      <div className="absolute inset-0 bg-[radial-gradient(90%_80%_at_50%_50%,transparent_40%,rgba(3,2,1,0.92)_100%)]" />
    </div>
  );
}
import { blendOf, evaluate, Grades } from "./engine";
import {
  initialRun,
  quenchById,
  RunState,
  STEPS,
  Phase,
  Logged,
} from "./state";
import ParticleLayer, { burst } from "./ParticleLayer";
import Blueprint from "./Blueprint";
import Alloy from "./Alloy";
import Heat from "./Heat";
import Hammer from "./Hammer";
import Fold from "./Fold";
import Quench from "./Quench";
import Grind from "./Grind";
import Hilt from "./Hilt";
import Reveal from "./Reveal";
import { Btn } from "./ui";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";

const PROFILE_N = 18;
const RAW = 1.34;

function blendColour(ids: string[]) {
  const list = ids.map((id) => INGOTS.find((i) => i.id === id)!).filter(Boolean);
  if (!list.length) return "#b9bcc0";
  const r = Math.round(list.reduce((s, i) => s + parseInt(i.colour.slice(1, 3), 16), 0) / list.length);
  const g = Math.round(list.reduce((s, i) => s + parseInt(i.colour.slice(3, 5), 16), 0) / list.length);
  const b = Math.round(list.reduce((s, i) => s + parseInt(i.colour.slice(5, 7), 16), 0) / list.length);
  return `rgb(${r},${g},${b})`;
}

function Title({ onEnter, onClose }: { onEnter: () => void; onClose?: () => void }) {
  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden">
      <ForgeBackdrop />

      <div className="anim-in text-center">
        <div className="font-body text-[15px] tracking-[0.5em] text-flare/60">鍛 冶 场</div>
        <h1 className="mt-2 font-display text-5xl font-black tracking-[0.22em] text-flare glow-ember engraved xl:text-7xl">
          EMBERHOLD
        </h1>
        <div className="mt-1 font-display text-lg tracking-[0.4em] text-parch/70">SMITHY &amp; FORGE</div>
        <p className="mx-auto mt-6 max-w-[560px] font-body text-[15px] italic leading-relaxed text-parch/60">
          No sliders. No number juggling. You will charge a crucible, work the bellows, land every
          hammer blow with your own hands, weld, quench, temper, grind and mount the blade — and the
          weapon you walk out with will be exactly the weapon you earned.
        </p>
        <div className="mt-8 flex items-center justify-center gap-4">
          <Btn
            tone="ember"
            className="px-12 py-4 text-[13px]"
            onClick={() => {
              sfx.clang(1);
              burst(window.innerWidth / 2, window.innerHeight * 0.62, 40, 1.6, 28);
              onEnter();
            }}
          >
            Enter the smithy
          </Btn>
          {onClose && (
            <Btn
              tone="iron"
              className="px-6 py-4 text-[13px]"
              onClick={onClose}
            >
              Back to World
            </Btn>
          )}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-1 font-mono text-[10px] text-parch/35">
          <span>SPACE · hammer / hold</span>
          <span>CLICK · strike &amp; select</span>
          <span>ESC · leave the workshop</span>
          <span>SOUND ON · headphones advised</span>
        </div>
      </div>
    </div>
  );
}

export default function ForgeApp({
  onEquip,
  onClose,
}: {
  onEquip?: (weaponData: any) => void;
  onClose?: () => void;
} = {}) {
  const [phase, setPhase] = useState<Phase>("title");
  const [run, setRun] = useState<RunState>(initialRun);
  const [heatsLeft, setHeatsLeft] = useState(0);
  const [coins, setCoins] = useState(1200);
  const [muted, setMuted] = useState(false);
  const [log, setLog] = useState<Logged[]>([]);

  useEffect(() => {
    sfx.setMuted(muted);
  }, [muted]);

  const arch = run.arch;
  const med = quenchById(run.medium, QUENCHES);
  const ingots = run.ingots.map((id) => INGOTS.find((i) => i.id === id)!).filter(Boolean);
  const colour = blendColour(run.ingots);

  const ev = useMemo(() => {
    if (!arch) return null;
    return evaluate(
      arch,
      ingots.length ? ingots : [INGOTS[0]],
      med,
      run.temperIndex,
      run.parts,
      run.balance,
      run.grades,
      run.profile.length ? run.profile : Array(PROFILE_N).fill(RAW),
      run.overheat,
    );
  }, [arch, run.ingots, run.medium, run.temperIndex, run.parts, run.balance, run.grades, run.profile, run.overheat]);

  const stepIndex = STEPS.findIndex((s) => s.phase === phase);

  const patch = (p: Partial<RunState>) => setRun((r) => ({ ...r, ...p }));

  const startForge = (a: Archetype, order: string | null) => {
    setRun((r) => ({ ...initialRun(), ingots: r.ingots, arch: a, order }));
    setHeatsLeft(a.heat.heats);
    setPhase("alloy");
  };

  const leave = () => {
    setPhase("blueprint");
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (phase === "blueprint" || phase === "title") {
          onClose?.();
        } else if (phase !== "reveal") {
          leave();
        }
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [phase, onClose]);

  if (phase === "title")
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-ink">
        <ParticleLayer />
        <Title
          onEnter={() => {
            setRun(initialRun());
            setPhase("blueprint");
          }}
          onClose={onClose}
        />
      </div>
    );

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-ink">
      <ForgeBackdrop />
      <ParticleLayer />

      {/* ---------------- header ---------------- */}
      <header className="relative z-30 flex items-center gap-4 border-b border-rust/30 bg-gradient-to-b from-black/80 to-black/30 px-5 py-2">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[13px] font-black tracking-widest2 text-flare glow-ember">
            EMBERHOLD
          </span>
          <span className="font-body text-[16px] text-flare/40">鍛</span>
          {arch && <span className="font-mono text-[10px] text-parch/40">/ {arch.name}</span>}
        </div>

        {/* step tracker */}
        <div className="mx-auto flex items-center">
          {STEPS.map((s, i) => {
            const active = s.phase === phase;
            const past = i < stepIndex;
            return (
              <div key={s.phase} className="flex items-center">
                <div
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border font-body text-[13px] transition-all duration-300",
                    active
                      ? "scale-110 border-flare bg-ember/25 text-flare shadow-[0_0_18px_-2px_rgba(255,180,92,0.9)]"
                      : past
                        ? "border-[#9ec98a]/50 bg-[#9ec98a]/10 text-[#9ec98a]"
                        : "border-rust/25 text-parch/25",
                  )}
                  title={s.label}
                >
                  {s.kanji}
                </div>
                {active && (
                  <span className="ml-1 mr-1 hidden font-display text-[9px] tracking-widest2 text-flare/80 uppercase md:inline">
                    {s.label}
                  </span>
                )}
                {i < STEPS.length - 1 && (
                  <span className={cn("h-px w-4", past ? "bg-[#9ec98a]/40" : "bg-rust/25")} />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-sm border border-rust/40 bg-black/50 px-2 py-1 font-mono text-[10px] text-parch/70">
            ◈ {coins}
          </span>
          <button
            onClick={() => setMuted((m) => !m)}
            className="rounded-sm border border-rust/40 bg-black/50 px-2 py-1 font-mono text-[10px] text-parch/60 hover:text-parch"
          >
            {muted ? "🔇" : "🔊"}
          </button>
          {phase !== "reveal" && (
            <button
              onClick={leave}
              className="rounded-sm border border-rust/40 bg-black/50 px-2 py-1 font-display text-[9px] tracking-widest2 text-parch/60 uppercase hover:text-parch"
            >
              leave · esc
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-sm border border-red-500/50 bg-red-950/40 px-2 py-1 font-display text-[9px] tracking-widest2 text-red-300 uppercase hover:bg-red-900/60"
            >
              ✕ Exit Smithy
            </button>
          )}
        </div>
      </header>

      {/* ---------------- stage ---------------- */}
      <main className="relative z-20 min-h-0 flex-1 overflow-y-auto">
        {phase === "blueprint" && <Blueprint onStart={startForge} coins={coins} />}

        {phase === "alloy" && (
          <Alloy
            picked={run.ingots}
            setPicked={(v) => patch({ ingots: v })}
            onDone={() => {
              setPhase("heat");
              setHeatsLeft(arch?.heat.heats ?? 3);
            }}
          />
        )}

        {phase === "heat" && arch && (
          <Heat
            arch={arch}
            heatsLeft={heatsLeft}
            onAbort={leave}
            onDone={(score, _temp, burn) => {
              patch({
                grades: { ...run.grades, heat: score } as Grades,
                overheat: run.overheat || burn,
              });
              setPhase("hammer");
            }}
          />
        )}

        {phase === "hammer" && arch && (
          <Hammer
            arch={arch}
            heatsLeft={heatsLeft}
            profile={run.profile.length ? run.profile : Array(PROFILE_N).fill(RAW)}
            setProfile={(p) => patch({ profile: p })}
            onReheat={() => {
              setHeatsLeft((h) => Math.max(0, h - 1));
              setPhase("heat");
            }}
            onDone={(grade) => {
              patch({ grades: { ...run.grades, hammer: grade } as Grades });
              setPhase("fold");
            }}
          />
        )}

        {phase === "fold" && arch && (
          <Fold
            arch={arch}
            onDone={(grade, layers) => {
              patch({ grades: { ...run.grades, fold: grade } as Grades, layers });
              setPhase("quench");
            }}
          />
        )}

        {phase === "quench" && arch && (
          <Quench
            arch={arch}
            onDone={(q, t, medium, ti) => {
              patch({
                grades: { ...run.grades, quench: q, temper: t } as Grades,
                medium,
                temperIndex: ti,
              });
              setPhase("grind");
            }}
          />
        )}

        {phase === "grind" && arch && (
          <Grind
            arch={arch}
            onDone={(grade) => {
              patch({ grades: { ...run.grades, grind: grade } as Grades });
              setPhase("hilt");
            }}
          />
        )}

        {phase === "hilt" && arch && ev && (
          <Hilt
            arch={arch}
            parts={run.parts}
            setParts={(p) => patch({ parts: p })}
            balance={run.balance}
            setBalance={(v) => patch({ balance: v })}
            name={run.name}
            setName={(v) => patch({ name: v })}
            profile={run.profile.length ? run.profile : Array(PROFILE_N).fill(RAW)}
            colour={colour}
            ev={ev}
            onDone={() => setPhase("reveal")}
          />
        )}

        {phase === "reveal" && arch && ev && (
          <Reveal
            arch={arch}
            ev={ev}
            profile={run.profile.length ? run.profile : Array(PROFILE_N).fill(RAW)}
            parts={run.parts}
            name={run.name}
            colour={colour}
            layers={run.layers}
            onEquip={onEquip}
            onAgain={() => {
              const payout = ev.stats.value;
              setCoins((c) => c + payout);
              setLog((l) => [
                {
                  id: Math.random().toString(36).slice(2),
                  name: run.name || `Unsigned ${arch.name}`,
                  arch: arch.name,
                  rank: ev.rank.code,
                  mastery: ev.mastery,
                  value: payout,
                  colour: ev.rank.colour,
                },
                ...l,
              ].slice(0, 8));
              sfx.chime(6);
              setRun((r) => ({ ...initialRun(), ingots: r.ingots, arch: r.arch }));
              setPhase("blueprint");
            }}
          />
        )}
      </main>

      {/* ---------------- ledger ---------------- */}
      {log.length > 0 && phase !== "reveal" && (
        <div className="relative z-30 flex items-center gap-2 overflow-x-auto border-t border-rust/25 bg-black/60 px-4 py-1.5">
          <span className="shrink-0 font-display text-[9px] tracking-widest2 text-flare/50 uppercase">
            ledger
          </span>
          {log.map((l) => (
            <span
              key={l.id}
              className="shrink-0 rounded-sm border px-2 py-0.5 font-mono text-[9px]"
              style={{ borderColor: `${l.colour}55`, color: l.colour }}
            >
              {l.rank} · {l.name} · ◈{l.value}
            </span>
          ))}
        </div>
      )}

      {/* blend hint */}
      {phase !== "blueprint" && run.ingots.length > 0 && (
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-30 -translate-x-1/2 font-mono text-[9px] text-parch/25">
          {blendOf(ingots).carbon.toFixed(2)}% C · charge {run.ingots.length}/4
        </div>
      )}

    </div>
  );
}
