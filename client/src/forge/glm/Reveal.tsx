import { useState } from "react";
import { Archetype, GUARDS, GRIPS, POMMELS } from "./data";
import { Evaluation, GRADE_COLOUR, GRADE_LABELS, letter } from "./engine";
import { Btn, Panel, StatRow } from "./ui";
import WeaponRender from "./WeaponRender";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst } from "./ParticleLayer";

export default function Reveal({
  arch,
  ev,
  profile,
  parts,
  name,
  colour,
  layers,
  onAgain,
  onEquip,
}: {
  arch: Archetype;
  ev: Evaluation;
  profile: number[];
  parts: { guard: string; grip: string; pommel: string };
  name: string;
  colour: string;
  layers: number;
  onAgain: () => void;
  onEquip?: (weaponData: any) => void;
}) {
  const [test, setTest] = useState(false);
  const guard = GUARDS.find((g) => g.id === parts.guard)!;
  const grip = GRIPS.find((g) => g.id === parts.grip)!;
  const pommel = POMMELS.find((g) => g.id === parts.pommel)!;
  const title = name.trim() || `Unsigned ${arch.name}`;
  const dmg = Math.round((ev.stats.cut * 0.6 + ev.stats.thrust * 0.4) * (0.7 + ev.mastery * 0.6));

  const N = profile?.length || 1;
  const baseAvg = profile?.slice(0, Math.max(1, Math.floor(N * 0.25))).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(N * 0.25)) || 1;
  const tipAvg = profile?.slice(Math.floor(N * 0.75)).reduce((a, b) => a + b, 0) / Math.max(1, N - Math.floor(N * 0.75)) || 1;
  const dynamicSori = Number(Math.max(0.4, Math.min(4.5, (arch.curve ?? 0.018) * 100 + (baseAvg - tipAvg) * 1.8)).toFixed(1));
  const baseThickMm = Number((7.5 * Math.max(0.5, Math.min(1.3, baseAvg))).toFixed(1));
  const tipThickMm = Number((4.5 * Math.max(0.4, Math.min(1.2, tipAvg))).toFixed(1));
  const baseWidthCm = Number((3.2 * (1 + (1 - baseAvg) * 0.5)).toFixed(1));
  const tipWidthCm = Number((2.2 * (1 + (1 - tipAvg) * 0.65)).toFixed(1));

  const doTest = (e: React.MouseEvent) => {
    setTest(true);
    sfx.shing();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.4, 26, 1.4, 200);
    setTimeout(() => setTest(false), 1600);
  };

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      {/* ---------- hero ---------- */}
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-7">
        <div className="relative flex h-[52%] min-h-[220px] w-full items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(45% 45% at 50% 50%, ${ev.rank.colour}22, transparent 70%)` }}
          />
          <WeaponRender
            arch={arch}
            profile={profile}
            parts={parts}
            guardColour={guard.colour}
            guardAccent={guard.accent}
            gripColour={grip.colour}
            gripAccent={grip.accent}
            pommelColour={pommel.colour}
            colour={colour}
            polish={1}
            hamon={ev.hamon}
            engraving={name}
            className="h-full w-full drop-shadow-[0_20px_34px_rgba(0,0,0,0.8)] anim-in"
          />
        </div>

        <div className="mt-2 text-center anim-in">
          <div className="font-display text-[10px] tracking-widest2 text-parch/45 uppercase">
            {arch.name} · {arch.kanji} · {layers} layers
          </div>
          <h2
            className="font-display text-3xl font-black tracking-[0.16em] engraved"
            style={{ color: ev.rank.colour, textShadow: `0 0 30px ${ev.rank.colour}66` }}
          >
            {title.toUpperCase()}
          </h2>
          <div className="mt-1 flex items-center justify-center gap-3">
            <span
              className="rounded-sm border px-3 py-1 font-display text-sm font-black tracking-widest2"
              style={{ borderColor: `${ev.rank.colour}88`, color: ev.rank.colour, background: `${ev.rank.colour}12` }}
            >
              {ev.rank.code}
            </span>
            <span className="font-body text-[15px] italic text-parch/70">{ev.rank.title}</span>
            <span className="font-mono text-[11px] text-parch/45">
              craft {Math.round(ev.mastery * 100)}%
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {ev.tags.map((t) => (
            <span
              key={t.text}
              className={cn(
                "rounded-sm border px-2 py-0.5 font-display text-[9px] tracking-widest2 uppercase",
                t.good ? "border-[#9ec98a]/50 text-[#b6dfa2]" : "border-blood/60 text-[#e2937a]",
              )}
            >
              {t.good ? "◆" : "✖"} {t.text}
            </span>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Btn tone="iron" onClick={doTest}>
            Test the cut
          </Btn>
          <Btn tone="ember" onClick={onAgain}>
            Forge another
          </Btn>
          {onEquip && (
            <Btn
              tone="ember"
              className="border-amber-400/80 bg-gradient-to-r from-amber-600 to-yellow-600 px-5 font-bold tracking-wider text-black shadow-[0_0_20px_rgba(245,158,11,0.5)] hover:from-amber-500 hover:to-yellow-500"
              onClick={() => onEquip({ arch, ev, profile, parts, name: name || arch.name, colour, layers })}
            >
              ⚔ Equip Blade &amp; Return
            </Btn>
          )}
        </div>
      </div>

      {/* ---------- sheet ---------- */}
      <div className="col-span-12 flex flex-col gap-3 overflow-y-auto lg:col-span-5">
        <Panel title="Weapon Sheet" className="p-3">
          <div className="space-y-1.5">
            <StatRow label="Cut" value={ev.stats.cut} max={140} colour="#e2725b" />
            <StatRow label="Thrust" value={ev.stats.thrust} max={140} colour="#8fb6d6" />
            <StatRow label="Speed" value={ev.stats.speed} max={140} colour="#e0c46a" />
            <StatRow label="Poise" value={ev.stats.poise} max={140} colour="#9ec98a" />
            <StatRow label="Durability" value={ev.stats.durability} colour="#c9a06a" />
            <StatRow label="Keenness" value={ev.stats.keen} colour="#cfd6de" />
            <StatRow label="Handling" value={ev.stats.handling} colour="#b9a4e0" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-rust/25 pt-2 text-center font-mono text-[10px]">
            <div>
              <div className="text-parch/35">MASS</div>
              <div className="text-parch/90">{ev.stats.mass.toFixed(2)}kg</div>
            </div>
            <div>
              <div className="text-parch/35">REACH</div>
              <div className="text-parch/90">{ev.stats.reach}cm</div>
            </div>
            <div>
              <div className="text-parch/35">POB</div>
              <div className="text-parch/90">{ev.stats.pob}cm</div>
            </div>
          </div>
        </Panel>

        <Panel title="Forged Blade Geometry" className="p-3">
          <div className="grid grid-cols-2 gap-2 text-center font-mono text-[10px]">
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[8px] text-parch/40 uppercase">Sori Curvature</div>
              <div className="font-display text-xs font-bold text-flare">{dynamicSori} cm</div>
            </div>
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[8px] text-parch/40 uppercase">Distal Taper</div>
              <div className="font-display text-xs font-bold text-parch/90">{baseThickMm}mm → {tipThickMm}mm</div>
            </div>
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[8px] text-parch/40 uppercase">Blade Width</div>
              <div className="font-display text-xs font-bold text-parch/90">{baseWidthCm}cm → {tipWidthCm}cm</div>
            </div>
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[8px] text-parch/40 uppercase">Draw Efficiency</div>
              <div className="font-display text-xs font-bold text-amber-400">+{Math.round(dynamicSori * 5)}% cut bonus</div>
            </div>
          </div>
        </Panel>

        <Panel title="Craft Record" className="p-3">
          <div className="space-y-1.5">
            {GRADE_LABELS.map((g) => {
              const v = ev.grades[g.key];
              return (
                <div key={g.key} className="flex items-center gap-2">
                  <span className="w-24 font-display text-[9px] tracking-[0.16em] text-parch/50 uppercase">
                    {g.label}
                  </span>
                  <div className="h-[7px] flex-1 overflow-hidden rounded-sm bg-black/60">
                    <div
                      className="h-full transition-all duration-1000"
                      style={{
                        width: `${v * 100}%`,
                        background: `linear-gradient(90deg,${GRADE_COLOUR[letter(v)]}44,${GRADE_COLOUR[letter(v)]})`,
                      }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-[10px]" style={{ color: GRADE_COLOUR[letter(v)] }}>
                    {letter(v)}
                  </span>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Proof" className="relative min-h-[120px] p-3">
          <div className="relative h-[92px] w-full overflow-hidden rounded-sm bg-[radial-gradient(70%_100%_at_50%_80%,rgba(90,60,30,0.4),rgba(0,0,0,0.7))]">
            {/* tatami roll target */}
            <svg viewBox="0 0 300 92" className="h-full w-full">
              <ellipse cx="150" cy="80" rx="70" ry="9" fill="#000" opacity="0.5" />
              <rect x="86" y="24" width="128" height="52" rx="8" fill="#c9bd93" />
              <rect x="86" y="24" width="128" height="52" rx="8" fill="url(#tat)" />
              <defs>
                <pattern id="tat" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M0,10 L10,0" stroke="#a89a6e" strokeWidth="1.4" />
                  <path d="M0,0 L10,10" stroke="#b6a97c" strokeWidth="1.4" />
                </pattern>
              </defs>
              <rect x="146" y="8" width="7" height="76" fill="#6a5a3a" />
              {test && (
                <>
                  <path
                    d="M60,20 L250,74"
                    stroke="#fff"
                    strokeWidth="3"
                    className="anim-flash"
                    style={{ filter: "drop-shadow(0 0 8px #fff)" }}
                  />
                  <path d="M86,42 L214,50" stroke="#7a6a44" strokeWidth="2" strokeDasharray="3 2" />
                </>
              )}
            </svg>
            {test && (
              <div
                className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 font-display text-2xl font-black anim-pop"
                style={{ color: ev.rank.colour, textShadow: "0 0 20px currentColor" }}
              >
                {dmg}
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-mono text-[9px] text-parch/40">
              {test
                ? `clean cut · ${dmg} damage · ${ev.stats.keen}% keen`
                : "roll a tatami against it"}
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-[9px] tracking-widest2 text-parch/45 uppercase">Market value</span>
            <span className="font-mono text-[15px] text-flare">◈ {ev.stats.value}</span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
