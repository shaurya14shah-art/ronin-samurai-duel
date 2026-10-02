import { useEffect, useRef, useState } from "react";
import { Archetype } from "./data";
import { GRADE_COLOUR } from "./engine";
import { Btn, Panel } from "./ui";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst } from "./ParticleLayer";

export default function Fold({
  arch,
  onDone,
}: {
  arch: Archetype;
  onDone: (grade: number, layers: number) => void;
}) {
  const total = Math.max(1, arch.folds);
  const [fold, setFold] = useState(0);
  const [angle, setAngle] = useState(0);
  const [arc, setArc] = useState(() => 30 + Math.random() * 300);
  const [scores, setScores] = useState<number[]>([]);
  const [flash, setFlash] = useState<{ txt: string; c: string } | null>(null);
  const angRef = useRef(0);
  const doneRef = useRef(false);
  const layers = Math.pow(2, fold);

  const halfArc = Math.max(11, 30 - fold * 4.5);
  const speed = 150 + fold * 46 + arch.difficulty * 12;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      angRef.current = (angRef.current + (speed * dt) / 1000) % 360;
      setAngle(angRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [speed]);

  const diff = (a: number, b: number) => {
    let d = Math.abs(a - b) % 360;
    if (d > 180) d = 360 - d;
    return d;
  };

  const doFold = (e?: React.MouseEvent) => {
    if (doneRef.current) return;
    const d = diff(angle, arc);
    const good = d <= halfArc;
    const acc = Math.max(0, 1 - d / (halfArc * 2.4));
    const next = [...scores, good ? 0.6 + acc * 0.4 : acc * 0.25];
    setScores(next);
    if (good) {
      sfx.clang(0.9);
      sfx.chime(fold);
      setFlash({ txt: "WELDED", c: GRADE_COLOUR.EXCELLENT });
      const r = (e?.currentTarget as HTMLElement)?.getBoundingClientRect();
      if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 22, 1.3, 30);
    } else {
      sfx.fail();
      setFlash({ txt: "COLD SHUNT", c: "#9b4a3a" });
    }
    setTimeout(() => setFlash(null), 900);
    if (fold + 1 >= total) {
      doneRef.current = true;
      const g = next.reduce((s, v) => s + v, 0) / next.length;
      setTimeout(() => onDone(g, Math.pow(2, total)), 950);
    }
    setFold((f) => f + 1);
    setArc(30 + Math.random() * 300);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        doFold();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const R = 96;
  const polar = (a: number, r: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return [200 + Math.cos(rad) * r, 170 + Math.sin(rad) * r];
  };
  const arcPath = (a0: number, a1: number, r: number) => {
    const [x0, y0] = polar(a0, r);
    const [x1, y1] = polar(a1, r);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1}`;
  };

  return (
    <div className="grid h-full grid-cols-12 items-stretch gap-4 p-4">
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-7">
        <div
          onPointerDown={doFold}
          className="relative h-[340px] w-[400px] cursor-crosshair select-none"
        >
          <svg viewBox="0 0 400 340" className="h-full w-full">
            <defs>
              <radialGradient id="foldGlow" cx="50%" cy="50%">
                <stop offset="0%" stopColor="#ff9a3d" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="200" cy="170" r="130" fill="url(#foldGlow)" className="anim-flicker" />
            {/* base ring */}
            <circle cx="200" cy="170" r={R} fill="none" stroke="rgba(0,0,0,0.6)" strokeWidth="14" />
            <circle cx="200" cy="170" r={R} fill="none" stroke="#4a3323" strokeWidth="1" />
            {/* target arc */}
            <path
              d={arcPath(arc - halfArc, arc + halfArc, R)}
              fill="none"
              stroke="#ffc46b"
              strokeWidth="14"
              strokeLinecap="round"
              opacity="0.9"
              style={{ filter: "drop-shadow(0 0 8px #ff9a3d)" }}
            />
            {/* ticks */}
            {Array.from({ length: 24 }).map((_, i) => {
              const [x0, y0] = polar(i * 15, R + 11);
              const [x1, y1] = polar(i * 15, R + 17);
              return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#8a6a4a" strokeWidth="1" opacity="0.5" />;
            })}
            {/* needle */}
            <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: "200px 170px" }}>
              <line x1="200" y1="170" x2="200" y2={170 - R - 8} stroke="#fff4dc" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="200" y1="170" x2="200" y2={170 - R - 8} stroke="#ff8a3d" strokeWidth="7" opacity="0.35" strokeLinecap="round" />
            </g>
            <circle cx="200" cy="170" r="9" fill="#241812" stroke="#c9a06a" strokeWidth="1.5" />
            {/* folded billet inside */}
            <g transform="translate(200,170)">
              {Array.from({ length: Math.min(24, layers) }).map((_, i) => {
                const y = -34 + (i / Math.max(1, Math.min(24, layers) - 1 || 1)) * 68;
                return (
                  <rect
                    key={i}
                    x={-62 + (i % 2) * 5}
                    y={y}
                    width={124 - (i % 2) * 10}
                    height={Math.max(1.4, 62 / Math.min(24, layers))}
                    rx={0.6}
                    fill={i % 3 === 0 ? "#cfd6de" : i % 3 === 1 ? "#9aa3ad" : "#6f7880"}
                    opacity={0.55 + (i % 4) * 0.11}
                  />
                );
              })}
              <rect x="-62" y="-36" width="124" height="72" fill="none" stroke="#ff8a3d" strokeWidth="1.2" opacity="0.35" />
            </g>
            <text x="200" y="316" textAnchor="middle" className="font-mono" fontSize="11" fill="#ffb45c" opacity="0.8">
              FOLD {Math.min(fold + 1, total)} / {total} · {Math.pow(2, Math.min(fold + 1, total))} LAYERS
            </text>
          </svg>
          {flash && (
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display text-2xl font-black tracking-widest2 anim-pop"
              style={{ color: flash.c, textShadow: `0 0 24px ${flash.c}` }}
            >
              {flash.txt}
            </div>
          )}
        </div>
        <div className="mt-1 text-center font-mono text-[10px] text-parch/40">
          click the ring · or press SPACE — weld on the bright arc
        </div>
      </div>

      <div className="col-span-12 flex flex-col gap-3 lg:col-span-5">
        <Panel title="Weld & Fold" className="p-3">
          <p className="font-body text-[13px] italic leading-snug text-parch/60">
            {arch.name} wants <b className="text-flare">{total}</b> fold
            {total > 1 ? "s" : ""}. Each weld doubles the layer count and drives slag out of the
            charge — but the fire only forgives a strike made on the bright arc. Miss it and you
            fold cold shunt into the billet forever.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[10px]">
            <div className="rounded-sm border border-rust/25 bg-black/40 p-2">
              <div className="text-parch/40">LAYERS</div>
              <div className="font-display text-lg text-flare">{layers.toLocaleString()}</div>
            </div>
            <div className="rounded-sm border border-rust/25 bg-black/40 p-2">
              <div className="text-parch/40">ARC</div>
              <div className={cn("font-display text-lg", halfArc < 18 ? "text-[#e2725b]" : "text-flare")}>
                ±{Math.round(halfArc * 10) / 10}°
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Weld Record" className="min-h-0 flex-1 p-3">
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: total }).map((_, i) => {
              const s = scores[i];
              return (
                <div
                  key={i}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-sm border font-mono text-[10px]",
                    s === undefined
                      ? "border-rust/25 text-parch/25"
                      : s > 0.5
                        ? "border-flare/60 bg-ember/15 text-flare"
                        : "border-blood/60 bg-blood/20 text-[#e08a72]",
                  )}
                >
                  {s === undefined ? i + 1 : Math.round(s * 100)}
                </div>
              );
            })}
          </div>
          {scores.length > 0 && (
            <div className="mt-3 font-body text-[13px] italic text-parch/55">
              {scores[scores.length - 1] > 0.5
                ? "Clean weld — the billet rang true."
                : "A cold lap. There is a flaw in there now, and there always will be."}
            </div>
          )}
          <div className="mt-4 flex justify-end">
            <Btn tone="ghost" onClick={() => onDone(scores.reduce((s, v) => s + v, 0) / Math.max(1, scores.length), layers)}>
              {fold >= total ? "Continue" : "Stop folding early"}
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}
