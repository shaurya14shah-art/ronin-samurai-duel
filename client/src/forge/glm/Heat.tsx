import { useEffect, useRef, useState } from "react";
import { Archetype } from "./data";
import { letter, GRADE_COLOUR } from "./engine";
import { Btn, Panel } from "./ui";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst, emberAt, smokeAt } from "./ParticleLayer";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function heatColour(t: number) {
  const stops: [number, string][] = [
    [20, "#241c19"],
    [420, "#3a1006"],
    [650, "#6e1a04"],
    [850, "#b83205"],
    [1050, "#f0701a"],
    [1220, "#ffa62b"],
    [1330, "#ffdf9a"],
    [1500, "#fffbe8"],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t <= stops[i + 1][0]) {
      const k = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
      const p = (h: string) => [1, 3, 5].map((x) => parseInt(h.slice(x, x + 2), 16));
      const A = p(stops[i][1]);
      const B = p(stops[i + 1][1]);
      return `rgb(${A.map((v, j) => Math.round(lerp(v, B[j], k))).join(",")})`;
    }
  }
  return "#fffbe8";
}

export default function Heat({
  arch,
  heatsLeft,
  onDone,
  onAbort,
}: {
  arch: Archetype;
  heatsLeft: number;
  onDone: (score: number, temp: number, overheat: boolean) => void;
  onAbort: () => void;
}) {
  const [temp, setTemp] = useState(140);
  const [pump, setPump] = useState(false);
  const [res, setRes] = useState<{ s: number; t: number; burn: boolean } | null>(null);
  const pumpRef = useRef(false);
  const fireRef = useRef<HTMLDivElement | null>(null);
  const tempRef = useRef(140);
  const drifting = useRef(0);

  pumpRef.current = pump;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let bell = 0;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      drifting.current += dt * 0.001;
      const wobble = Math.sin(drifting.current * 1.7) * 26 + Math.sin(drifting.current * 4.3) * 14;
      let t = tempRef.current;
      if (pumpRef.current) {
        t += (0.34 * dt) * (1 + wobble * 0.006);
        bell += dt;
        if (bell > 620) {
          bell = 0;
          sfx.bellows();
          const r = fireRef.current?.getBoundingClientRect();
          if (r) {
            burst(r.left + r.width / 2, r.top + r.height * 0.5, 5, 1.5, 26);
            emberAt(r.left + r.width / 2 + (Math.random() - 0.5) * 90, r.top + r.height * 0.45);
          }
        }
      } else {
        t -= 0.045 * dt;
      }
      t = Math.max(60, Math.min(1620, t));
      tempRef.current = t;
      setTemp(Math.round(t));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        setPump(true);
      }
      if (e.code === "Enter" || e.code === "KeyD") draw();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setPump(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });

  const draw = () => {
    if (res) return;
    const t = tempRef.current;
    const centre = (arch.heat.lo + arch.heat.hi) / 2;
    const half = (arch.heat.hi - arch.heat.lo) / 2;
    const burn = t > arch.heat.hi + 110;
    let s: number;
    if (t < arch.heat.lo - 40) {
      s = Math.max(0, 0.42 - (arch.heat.lo - t) / 1600);
    } else if (t > arch.heat.hi + 40) {
      s = Math.max(0, 0.4 - (t - arch.heat.hi) / 900);
    } else {
      s = 1 - Math.abs(t - centre) / (half + 26);
      s = 0.72 + s * 0.28;
    }
    if (burn) s *= 0.55;
    s = Math.max(0, Math.min(1, s));
    if (burn) sfx.crack();
    else if (s > 0.8) sfx.chime(3);
    else sfx.thud(120);
    const r = fireRef.current?.getBoundingClientRect();
    if (r) {
      burst(r.left + r.width / 2, r.top + r.height * 0.55, burn ? 46 : 20, burn ? 2.2 : 1.2, burn ? 18 : 32);
      smokeAt(r.left + r.width / 2, r.top + r.height * 0.4, burn ? 1.6 : 0.9);
    }
    setRes({ s, t, burn });
  };

  const glow = Math.max(0, Math.min(1, (temp - 380) / 1000));
  const inBand = temp >= arch.heat.lo && temp <= arch.heat.hi;
  const burning = temp > arch.heat.hi + 110;

  const barTop = 100 - (temp / 1620) * 100;
  const bandTop = 100 - (arch.heat.hi / 1620) * 100;
  const bandBot = 100 - (arch.heat.lo / 1620) * 100;

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      {/* -------- the forge -------- */}
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-8">
        <div
          ref={fireRef}
          className="relative h-[330px] w-full max-w-[620px]"
          onPointerDown={() => setPump(true)}
          onPointerUp={() => setPump(false)}
          onPointerLeave={() => setPump(false)}
        >
          <svg viewBox="0 0 620 330" className="h-full w-full select-none">
            <defs>
              <radialGradient id="coalG" cx="50%" cy="60%">
                <stop offset="0%" stopColor={heatColour(temp + 160)} />
                <stop offset="55%" stopColor={heatColour(temp)} />
                <stop offset="100%" stopColor="#160c07" />
              </radialGradient>
              <linearGradient id="brickG" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3a2a20" />
                <stop offset="100%" stopColor="#17100b" />
              </linearGradient>
              <filter id="fireBlur">
                <feGaussianBlur stdDeviation="10" />
              </filter>
            </defs>

            {/* hearth arch */}
            <path d="M40,330 L40,140 Q310,10 580,140 L580,330 Z" fill="url(#brickG)" stroke="#5a3d26" strokeWidth="2" />
            {Array.from({ length: 7 }).map((_, i) => (
              <path
                key={i}
                d={`M${60 + i * 74},330 L${60 + i * 74},${300 - Math.abs(i - 3) * 22}`}
                stroke="#000"
                strokeOpacity="0.35"
                strokeWidth="2"
              />
            ))}
            {/* firebox */}
            <path d="M110,330 L110,220 Q310,140 510,220 L510,330 Z" fill="#0c0705" />
            <ellipse cx="310" cy="286" rx="200" ry="52" fill="url(#coalG)" filter="url(#fireBlur)" opacity={0.35 + glow * 0.65} className="anim-flicker" />
            {/* coals */}
            {Array.from({ length: 16 }).map((_, i) => {
              const a = (i / 16) * Math.PI * 2;
              const cx = 310 + Math.cos(a) * (60 + (i % 4) * 34);
              const cy = 288 + Math.sin(a) * 20;
              return (
                <ellipse
                  key={i}
                  cx={cx}
                  cy={cy}
                  rx={16 + (i % 3) * 7}
                  ry={11 + (i % 4) * 4}
                  fill={heatColour(temp - 40 + (i % 5) * 26)}
                  opacity={0.35 + glow * 0.6}
                  className="anim-flicker"
                  style={{ animationDelay: `${i * 0.13}s` }}
                />
              );
            })}
            {/* billet in the fire */}
            <g transform={`translate(310,270) scale(${1 + glow * 0.06})`}>
              <rect x={-120} y={-9} width={240} height={18} rx={3} fill={heatColour(temp)} />
              <rect x={-120} y={-9} width={240} height={18} rx={3} fill="#fff" opacity={glow * 0.12} />
              <rect x={-120} y={-9} width={240} height={18} rx={3} fill="none" stroke="#000" strokeOpacity="0.4" />
              <rect x={-130} y={-13} width={240} height={26} rx={6} fill={heatColour(temp)} opacity={glow * 0.5} filter="url(#fireBlur)" />
            </g>
            {/* smoke / heat shimmer */}
            {burning && (
              <g className="anim-flicker">
                <ellipse cx="310" cy="150" rx="120" ry="46" fill="#ff5a1a" opacity="0.18" filter="url(#fireBlur)" />
              </g>
            )}
          </svg>

          <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center">
            <div
              className={cn(
                "font-display text-[11px] tracking-widest2 uppercase transition-all",
                inBand ? "text-flare glow-ember anim-breathe" : "text-parch/35",
              )}
            >
              {burning
                ? "⚠ burning — the steel is sparking"
                : inBand
                  ? "forging heat — draw it now"
                  : temp > arch.heat.hi
                    ? "too hot"
                    : "too cold"}
            </div>
            <div className="font-mono text-[10px] text-parch/40">
              hold anywhere / SPACE to pump the bellows
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          {!res ? (
            <>
              <button
                onPointerDown={() => setPump(true)}
                onPointerUp={() => setPump(false)}
                onPointerLeave={() => setPump(false)}
                className={cn(
                  "relative h-16 w-16 rounded-full border-2 border-rust/60 bg-gradient-to-b from-[#4a3423] to-[#1a110a] font-display text-[10px] tracking-widest2 text-parch/80 uppercase transition-transform",
                  pump && "scale-90 border-flare",
                )}
              >
                <span className="block text-[18px]">🜂</span>
                pump
              </button>
              <Btn tone="ember" className="px-8 py-3 text-[12px]" onClick={draw}>
                Draw the billet
              </Btn>
              <div className="font-mono text-[10px] text-parch/40">
                or press <b className="text-parch/70">D</b>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-4">
              <div
                className="font-display text-2xl font-black tracking-widest2"
                style={{ color: GRADE_COLOUR[letter(res.s)], textShadow: "0 0 24px currentColor" }}
              >
                {letter(res.s)}
              </div>
              <div className="font-body text-[13px] italic text-parch/60">
                {res.burn
                  ? "Sparks flew off the tip — you have burnt the grain."
                  : res.s > 0.85
                    ? "A clean yellow heat. The steel moves like clay."
                    : res.s > 0.6
                      ? "Good working heat."
                      : "The heat was off. The steel fought you."}
              </div>
              <Btn
                tone="ember"
                onClick={() =>
                  onDone(res.s, res.t, res.burn)
                }
              >
                To the anvil
              </Btn>
            </div>
          )}
        </div>
      </div>

      {/* -------- thermometer + notes -------- */}
      <div className="col-span-12 flex gap-4 lg:col-span-4">
        <Panel title="Pyrometer" className="flex w-[110px] shrink-0 flex-col items-center py-3">
          <div className="relative h-full w-8">
            <div className="absolute inset-0 overflow-hidden rounded-full bg-black/70 shadow-[inset_0_2px_6px_rgba(0,0,0,0.9)]">
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-100"
                style={{
                  height: `${100 - barTop}%`,
                  background: `linear-gradient(to top, #4a1405, ${heatColour(temp)})`,
                  boxShadow: `0 0 18px ${heatColour(temp)}`,
                }}
              />
              <div className="absolute inset-0 flex flex-col justify-between opacity-25">
                {Array.from({ length: 12 }).map((_, i) => (
                  <span key={i} className="h-px w-full bg-parch" />
                ))}
              </div>
            </div>
            <div
              className="absolute -left-1 right-[-4px] rounded-sm border border-flare/60 bg-flare/15"
              style={{ top: `${bandTop}%`, height: `${bandBot - bandTop}%` }}
            />
            <div
              className="absolute -left-2 h-[2px] w-[calc(100%+16px)] bg-parch/80 shadow-[0_0_8px_#fff]"
              style={{ top: `${barTop}%` }}
            />
          </div>
          <div className="mt-2 font-mono text-[15px] text-flare glow-ember">{temp}°</div>
          <div className="text-center font-mono text-[8px] leading-tight text-parch/40">
            {arch.heat.lo}–{arch.heat.hi}
            <br />
            working band
          </div>
        </Panel>

        <Panel title="Forge Notes" className="flex min-h-0 flex-1 flex-col p-3">
          <div className="space-y-3 font-body text-[13px] italic leading-snug text-parch/60">
            <p>
              <b className="font-display text-[10px] tracking-widest2 text-flare/80 not-italic">THE BAND</b>
              <br />
              {arch.name} wants {arch.heat.lo}–{arch.heat.hi}°C. At the bottom of the band the steel
              moves slowly and folds cold. Past the top it sparks and the grain turns to gravel.
            </p>
            <p>
              <b className="font-display text-[10px] tracking-widest2 text-flare/80 not-italic">BELLOWS</b>
              <br />
              Hold to force air. The bed climbs faster than it falls, but it wanders — watch the
              needle, not your hands.
            </p>
            <div className="rounded-sm border border-rust/30 bg-black/45 p-2 font-mono text-[10px] not-italic text-parch/70">
              Heats remaining <b className="text-flare">{heatsLeft}</b>
              <br />
              Strikes per heat <b className="text-flare">{arch.heat.strikes}</b>
            </div>
            <button onClick={onAbort} className="font-display text-[10px] tracking-widest2 text-parch/35 uppercase underline-offset-4 hover:text-parch/70 hover:underline">
              abandon the piece
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
