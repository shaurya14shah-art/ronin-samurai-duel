import { useEffect, useMemo, useRef, useState } from "react";
import { Archetype } from "./data";
import { GRADE_COLOUR, letter } from "./engine";
import { billetArch } from "./state";
import { Btn, Panel } from "./ui";
import WeaponRender from "./WeaponRender";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst } from "./ParticleLayer";

export function profileGrade(p: number[]) {
  if (!p.length) return 0;
  const dev = p.reduce((s, v) => s + Math.abs(v - 1), 0) / p.length;
  const thin = p.filter((v) => v < 0.84).length / p.length;
  const rough = p.reduce((s, v, i, a) => (i ? s + Math.abs(v - a[i - 1]) : 0), 0) / p.length;
  return Math.max(0, Math.min(1, 1 - dev / 0.24 - thin * 0.35 - rough * 1.1));
}

export default function Hammer({
  arch,
  heatsLeft,
  profile,
  setProfile,
  onReheat,
  onDone,
}: {
  arch: Archetype;
  heatsLeft: number;
  profile: number[];
  setProfile: (p: number[]) => void;
  onReheat: () => void;
  onDone: (grade: number) => void;
}) {
  const N = profile.length;
  // Generous strikes allowance (24 blows) for expressive blade shaping
  const [strikes, setStrikes] = useState(24);
  const [heat, setHeat] = useState(1);
  const [swing, setSwing] = useState(0);
  const [shake, setShake] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [hoverFrac, setHoverFrac] = useState<number | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const fieldRef = useRef<HTMLDivElement | null>(null);

  const billet = useMemo(() => billetArch(arch), [arch]);
  const target = useMemo(() => Array(N).fill(1), [N]);
  const grade = profileGrade(profile);
  const removed = Math.round(((1 - profile.reduce((s, v) => s + v, 0) / N) / 0.34) * 100);
  const minT = Math.min(...profile);

  // Live blade geometry and combat metrics derived from current hammer strokes
  const baseAvg = profile.slice(0, Math.max(1, Math.floor(N * 0.25))).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(N * 0.25));
  const tipAvg = profile.slice(Math.floor(N * 0.75)).reduce((a, b) => a + b, 0) / Math.max(1, N - Math.floor(N * 0.75));
  const avgThickness = profile.reduce((a, b) => a + b, 0) / N;

  const dynamicSori = Number(Math.max(0.4, Math.min(4.5, (arch.curve ?? 0.018) * 100 + (baseAvg - tipAvg) * 1.8)).toFixed(1));
  const baseThickMm = Number((7.5 * Math.max(0.5, Math.min(1.3, baseAvg))).toFixed(1));
  const tipThickMm = Number((4.5 * Math.max(0.4, Math.min(1.2, tipAvg))).toFixed(1));
  const cutEfficiencyBonus = Math.round(Math.min(99, Math.max(40, 52 + dynamicSori * 7 + (0.50 / Math.max(0.25, tipThickMm / 10)) * 26)));
  const tipSpeedBonus = Math.round(Math.max(-10, Math.min(35, (1.15 - tipAvg) * 60)));
  const poiseImpact = Math.round(Math.max(18, Math.min(55, 24 * (baseThickMm / 7.5))));

  useEffect(() => {
    // Generous workable forging heat window (~50s of hot steel)
    const id = setInterval(() => setHeat((h) => Math.max(0, h - 0.002)), 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        doStrike();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const profileRef = useRef(profile);
  profileRef.current = profile;

  function doStrike(customFrac?: number) {
    if (strikes <= 0) {
      setMsg(heatsLeft > 0 ? "Bellows rest — take it back to the fire for more heat." : "Draw complete. Finish the blade.");
      sfx.fail();
      return;
    }
    const c = cursorRef.current?.getBoundingClientRect();
    const f = fieldRef.current?.getBoundingClientRect();
    if (!f) return;

    let frac = customFrac;
    if (frac === undefined) {
      if (!c) return;
      frac = Math.max(0, Math.min(1, (c.left + c.width / 2 - f.left) / f.width));
    }

    if (heat < 0.10) {
      setMsg("Steel is stiffening. Reheat or finish the draw.");
      sfx.thud(70);
      if (c) burst(c.left + c.width / 2, c.top + c.height, 3, 0.3, 220);
      setStrikes((s) => Math.max(0, s - 1));
      return;
    }

    const power = 0.80 + heat * 0.45;
    const idx = Math.round(frac * (N - 1));
    const next = profileRef.current.slice();
    const sigma = 1.4;
    for (let d = -3; d <= 3; d++) {
      const i = idx + d;
      if (i < 0 || i >= N) continue;
      const w = Math.exp(-(d * d) / (2 * sigma * sigma));
      // Substantial visible displacement: hammer visibly shapes the steel
      next[i] = Math.max(0.35, next[i] - 0.22 * w * power);
    }
    profileRef.current = next;
    setProfile(next);
    setStrikes((s) => s - 1);
    setHeat((h) => Math.max(0, h - 0.012));
    setSwing((s) => s + 1);
    setShake((s) => s + 1);
    sfx.clang(0.6 + power * 0.5);
    const hitX = f.left + frac * f.width;
    const hitY = f.top + f.height * 0.5;
    burst(hitX, hitY, 18 + Math.round(power * 14), 1 + power * 0.7, 26 + heat * 14);
    setMsg(null);
  }

  const glow = Math.max(0, Math.min(1, heat));

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      {/* --------- anvil --------- */}
      <div className="relative col-span-12 flex flex-col lg:col-span-8">
        <div
          key={shake}
          className={cn("relative flex flex-1 items-center justify-center", shake > 0 && "anim-shake")}
        >
          <div
            ref={fieldRef}
            onMouseMove={(e) => {
              const f = fieldRef.current?.getBoundingClientRect();
              if (!f) return;
              setHoverFrac(Math.max(0, Math.min(1, (e.clientX - f.left) / f.width)));
            }}
            onMouseLeave={() => setHoverFrac(null)}
            onClick={(e) => {
              const f = fieldRef.current?.getBoundingClientRect();
              if (!f) return;
              const frac = Math.max(0, Math.min(1, (e.clientX - f.left) / f.width));
              doStrike(frac);
            }}
            className="relative h-[300px] w-full max-w-[760px] cursor-crosshair"
          >
            {/* ghost target */}
            <WeaponRender
              arch={billet}
              profile={target}
              ghost
              ghostColour="#ffc46b"
              className="absolute inset-0 h-full w-full opacity-70"
            />
            {/* the steel */}
            <WeaponRender
              arch={billet}
              profile={profile}
              steelOnly
              hot={glow}
              colour="#b6bcc4"
              className="absolute inset-0 h-full w-full"
            />
            {/* interactive mallet hover target */}
            {hoverFrac !== null && (
              <div
                className="pointer-events-none absolute top-0 h-full w-[2px] -translate-x-1/2 border-l border-dashed border-[#ffb45c]"
                style={{ left: `${hoverFrac * 100}%` }}
              >
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/85 px-1.5 py-0.5 font-mono text-[9px] text-flare shadow">
                  {hoverFrac < 0.28 ? "Tang (Habaki / Sturdiness)" : hoverFrac > 0.72 ? "Kissaki (Tip / Razor Speed)" : "Mid-Blade (Body & Sori Curve)"}
                </div>
              </div>
            )}
            {/* travelling cursor */}
            <div
              ref={cursorRef}
              className="absolute top-0 h-full w-[3px]"
              style={{
                animation: `sweepX ${arch.difficulty >= 4 ? 1.15 : 1.5}s linear infinite alternate`,
                background: "linear-gradient(to bottom, transparent, #ffe3a0 20%, #fff 50%, #ffe3a0 80%, transparent)",
                boxShadow: "0 0 14px #ffc46b",
                opacity: strikes > 0 ? 1 : 0.2,
              }}
            />
            {/* hammer */}
            <div
              key={swing}
              className="pointer-events-none absolute top-0 h-full w-full"
              style={{ animation: swing ? "hammerHold 0.34s ease-out" : undefined }}
            >
              <div
                className="absolute h-full w-[2px]"
                style={{
                  animation: `sweepX ${arch.difficulty >= 4 ? 1.15 : 1.5}s linear infinite alternate`,
                  background: "transparent",
                }}
              >
                <svg
                  viewBox="0 0 60 120"
                  className="absolute -top-6 h-[150px] w-[70px] origin-top"
                  style={{ transform: "translateX(-50%) rotate(-6deg)", left: 0 }}
                >
                  <g className={swing ? "anim-hit" : ""} style={{ transformOrigin: "30px 24px" }}>
                    <rect x="24" y="18" width="12" height="96" rx="4" fill="#3a2a1c" stroke="#1a120a" />
                    <rect x="24" y="18" width="5" height="96" fill="#5c4430" opacity="0.7" />
                    <path d="M4,4 L56,4 L56,30 L4,30 Z" fill="#4a4a52" stroke="#17181c" strokeWidth="1.5" />
                    <path d="M4,4 L56,4 L56,12 L4,12 Z" fill="#767a84" opacity="0.6" />
                    <path d="M56,10 L66,20 L56,26 Z" fill="#42454c" />
                  </g>
                </svg>
              </div>
            </div>
          </div>

          {msg && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-sm border border-blood/50 bg-black/80 px-3 py-1 font-display text-[10px] tracking-widest2 text-[#f0a08a] uppercase">
              {msg}
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <div className="font-mono text-[11px] text-parch/50">
            strikes left{" "}
            <b className="text-flare">{strikes}</b> · heats left <b className="text-flare">{heatsLeft}</b>
          </div>
          <Btn
            tone="iron"
            disabled={heatsLeft <= 0}
            onClick={() => {
              sfx.thud(110);
              onReheat();
            }}
          >
            Return to the fire
          </Btn>
          <Btn tone="ember" onClick={() => onDone(grade)}>
            Finish the draw
          </Btn>
        </div>
        <div className="text-center font-mono text-[10px] text-parch/35">
          click anywhere on the steel · or press SPACE — shape the tang, curve the spine, taper the tip
        </div>
      </div>

      {/* --------- readouts --------- */}
      <div className="col-span-12 flex flex-col gap-3 lg:col-span-4">
        <Panel title="Forged Blade Output" className="p-3">
          <div className="mb-2 grid grid-cols-2 gap-2 text-center font-mono text-[11px]">
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[9px] text-parch/40 uppercase">Curvature (Sori)</div>
              <div className="font-display text-sm font-bold text-flare">{dynamicSori} cm</div>
            </div>
            <div className="rounded border border-rust/30 bg-black/50 p-1.5">
              <div className="text-[9px] text-parch/40 uppercase">Distal Taper</div>
              <div className="font-display text-xs font-bold text-parch/90">{baseThickMm}mm → {tipThickMm}mm</div>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-rust/20 pt-2 font-mono text-[10px]">
            <div className="flex justify-between">
              <span className="text-parch/60">🗡 Cutting Efficiency:</span>
              <span className="font-bold text-amber-400">{cutEfficiencyBonus} / 100</span>
            </div>
            <div className="flex justify-between">
              <span className="text-parch/60">⚡ Tip Swing Speed:</span>
              <span className={tipSpeedBonus >= 0 ? "font-bold text-emerald-400" : "font-bold text-amber-400"}>
                {tipSpeedBonus >= 0 ? `+${tipSpeedBonus}%` : `${tipSpeedBonus}%`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-parch/60">🛡 Composure Poise:</span>
              <span className="font-bold text-sky-400">{poiseImpact}</span>
            </div>
          </div>

          <div className="mt-2.5 relative h-12 border-t border-rust/20 pt-1">
            <svg viewBox="0 0 100 35" className="h-full w-full">
              <path
                d={`M0,${35} ${profile
                  .map((v, i) => `L${(i / (N - 1)) * 100},${35 - v * 22}`)
                  .join(" ")} L100,35 Z`}
                fill="rgba(255,150,60,0.22)"
                stroke="#ffb45c"
                strokeWidth="0.9"
              />
              <path
                d={`M0,${35 - 22} L100,${35 - 22}`}
                stroke="#ffc46b"
                strokeWidth="0.5"
                strokeDasharray="1.5 1.5"
                opacity="0.6"
              />
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between font-mono text-[7px] text-parch/40 px-1">
              <span>Tang (Base)</span>
              <span>Shinogi (Body)</span>
              <span>Kissaki (Tip)</span>
            </div>
          </div>
        </Panel>

        <Panel title="Working Heat" className="p-3">
          <div className="relative h-4 overflow-hidden rounded-sm bg-black/70">
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${glow * 100}%`,
                background: `linear-gradient(90deg,#4a1405,#c33c05,#ffb03a,#fff2c4)`,
                boxShadow: "0 0 16px rgba(255,138,61,0.7)",
              }}
            />
            <div
              className="absolute inset-y-0 w-[2px] bg-[#ff8a6a]"
              style={{ left: "12%" }}
              title="cold"
            />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[9px] text-parch/45">
            <span>soft workable heat</span>
            <span style={{ color: heat < 0.15 ? "#e2725b" : "#ffc46b" }}>
              {heat < 0.15 ? "COOLING" : `${Math.round(glow * 100)}%`}
            </span>
          </div>
        </Panel>

        <Panel title="Smith's Notes" className="min-h-0 flex-1 p-3">
          <div className="space-y-1.5 font-body text-[12px] italic leading-snug text-parch/60">
            <p>
              <b className="font-display text-[9px] tracking-widest2 text-flare/80 not-italic">DIRECT STRIKING</b>
              <br />
              Click any section of the blade to hammer it directly. Hammering the tip thin increases speed and cutting sharpness; leaving the base thick maximizes poise and clash stability.
            </p>
            <p>
              <b className="font-display text-[9px] tracking-widest2 text-flare/80 not-italic">SORI CURVATURE</b>
              <br />
              Differential drawing creates natural upward curvature (sori). Click "Finish the draw" whenever you are satisfied.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
