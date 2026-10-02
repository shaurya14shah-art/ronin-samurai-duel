import { useEffect, useRef, useState } from "react";
import { Archetype, QUENCHES, TEMPER_COLOURS } from "./data";
import { GRADE_COLOUR, letter } from "./engine";
import { quenchById } from "./state";
import { Btn, Panel } from "./ui";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst, smokeAt } from "./ParticleLayer";
import WeaponRender from "./WeaponRender";
import { billetArch } from "./state";

type Phase = "choose" | "submerge" | "temper" | "report";

export default function Quench({
  arch,
  onDone,
}: {
  arch: Archetype;
  onDone: (quench: number, temper: number, medium: string, temperIndex: number) => void;
}) {
  const [phase, setPhase] = useState<Phase>("choose");
  const [medium, setMedium] = useState<string | null>(null);
  const [sub, setSub] = useState(0);
  const [held, setHeld] = useState(false);
  const [qScore, setQScore] = useState(0);
  const [ti, setTi] = useState(0);
  const [tScore, setTScore] = useState(0);
  const holdRef = useRef(false);
  const subRef = useRef(0);
  const troughRef = useRef<HTMLDivElement | null>(null);
  const hissRef = useRef(0);

  const med = quenchById(medium, QUENCHES);
  const barDur = 3400;
  const centre = 0.46 + med.severity * 0.24;
  const halfW = Math.max(0.055, 0.15 - med.crackRisk * 0.09);

  useEffect(() => {
    if (phase !== "submerge") return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (holdRef.current) {
        subRef.current = Math.min(1.15, subRef.current + dt / barDur);
        hissRef.current += dt;
        if (hissRef.current > 380) {
          hissRef.current = 0;
          sfx.hiss(0.4);
          const r = troughRef.current?.getBoundingClientRect();
          if (r) {
            smokeAt(r.left + r.width * (0.3 + Math.random() * 0.4), r.top + r.height * 0.4, 1.2);
            burst(r.left + r.width * Math.random(), r.top + r.height * 0.45, 3, 0.5, 200);
          }
        }
      }
      setSub(subRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  useEffect(() => {
    if (phase !== "temper") return;
    const id = setInterval(() => setTi((v) => (v + 1) % 5), 950);
    return () => clearInterval(id);
  }, [phase]);

  const startSubmerge = (id: string) => {
    setMedium(id);
    setPhase("submerge");
    sfx.hiss(0.6);
  };

  const release = () => {
    if (!held) return;
    setHeld(false);
    holdRef.current = false;
    const d = Math.abs(subRef.current - centre);
    let s = d <= halfW ? 0.82 + (1 - d / halfW) * 0.18 : Math.max(0, 0.78 - ((d - halfW) / 0.4) * 1.5);
    s = Math.max(0, Math.min(1, s));
    setQScore(s);
    if (s < 0.5) sfx.fail();
    else sfx.chime(2);
    setPhase("temper");
  };

  const stopTemper = () => {
    const d = Math.abs(ti - arch.temper);
    const s = Math.max(0, 1 - d * 0.32);
    setTScore(s);
    if (s > 0.8) sfx.chime(5);
    else sfx.thud(130);
    setPhase("report");
  };

  const quenchHint = QUENCHES.find((q) => q.id === arch.quench)!;

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-8">
        {phase === "choose" && (
          <div className="grid w-full max-w-[620px] grid-cols-2 gap-3">
            {QUENCHES.map((q) => (
              <button
                key={q.id}
                onClick={() => startSubmerge(q.id)}
                className={cn(
                  "panel group relative overflow-hidden rounded-sm p-3 text-left transition-all duration-300 hover:border-flare/70",
                  q.id === arch.quench && "border-flare/40",
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-10 w-10 shrink-0 rounded-sm border border-white/10"
                    style={{ background: `linear-gradient(160deg,${q.colour},#0b0d10)`, boxShadow: `0 0 18px -4px ${q.colour}` }}
                  />
                  <div className="min-w-0">
                    <div className="font-display text-[12px] tracking-[0.12em] text-parch">
                      {q.name} <span className="ml-1 text-flare/50">{q.kanji}</span>
                    </div>
                    <div className="font-mono text-[9px] text-parch/45">
                      severity {Math.round(q.severity * 100)} · crack risk {Math.round(q.crackRisk * 100)}
                    </div>
                  </div>
                </div>
                <p className="mt-2 font-body text-[12px] italic leading-snug text-parch/55">{q.blurb}</p>
                {q.id === arch.quench && (
                  <div className="mt-1 font-display text-[9px] tracking-widest2 text-flare/70 uppercase">
                    ✓ the pattern calls for this
                  </div>
                )}
              </button>
            ))}
          </div>
        )}

        {phase === "submerge" && (
          <div ref={troughRef} className="relative w-full max-w-[640px] select-none">
            <div className="relative h-[190px] w-full overflow-hidden rounded-sm border border-rust/30 bg-black/60">
              <div
                className="absolute inset-x-0 bottom-0 h-[62%] transition-opacity"
                style={{
                  background: `linear-gradient(to top, ${med.colour}, ${med.colour}22)`,
                  boxShadow: `inset 0 12px 30px ${med.colour}`,
                }}
              />
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="absolute inset-x-0 h-[2px] opacity-40"
                  style={{
                    bottom: `${28 + i * 12}%`,
                    background: "#cfe4ef",
                    animation: `flicker ${1.4 + i * 0.4}s ease-in-out infinite`,
                  }}
                />
              ))}
              {/* the blade plunging */}
              <div
                className="absolute left-1/2 h-[150px] w-[220px] -translate-x-1/2 transition-transform duration-200"
                style={{
                  transform: `translateX(-50%) translateY(${held ? 68 : -4}px) rotate(-7deg)`,
                }}
              >
                <WeaponRender
                  arch={billetArch(arch)}
                  steelOnly
                  hot={held ? 0.15 : 0.75}
                  className="h-full w-full"
                />
              </div>
              {held && <div className="absolute inset-0 bg-white/10" />}
            </div>

            <div className="mt-3">
              <div className="mb-1 flex justify-between font-display text-[9px] tracking-widest2 uppercase">
                <span className="text-parch/50">hold it under</span>
                <span className="font-mono text-parch/80">{(sub * 3.4).toFixed(2)}s</span>
              </div>
              <div className="relative h-8 overflow-hidden rounded-sm border border-rust/30 bg-black/70">
                <div
                  className="absolute inset-y-0 border-x border-flare/70 bg-flare/15"
                  style={{ left: `${(centre - halfW) * 100}%`, width: `${halfW * 2 * 100}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#4a1405] via-[#c33c05] to-[#ffb03a] opacity-70"
                  style={{ width: `${Math.min(100, sub * 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_10px_#fff]"
                  style={{ left: `${Math.min(100, sub * 100)}%` }}
                />
              </div>
              <div className="mt-3 flex justify-center">
                {!held ? (
                  <Btn
                    tone="ember"
                    className="px-10 py-3"
                    onClick={() => {
                      setHeld(true);
                      holdRef.current = true;
                      sfx.hiss(1.4);
                    }}
                  >
                    Plunge the blade
                  </Btn>
                ) : (
                  <Btn tone="iron" className="px-10 py-3 anim-breathe" onClick={release}>
                    Pull it out
                  </Btn>
                )}
              </div>
              <div className="text-center font-mono text-[10px] text-parch/40">
                pull inside the bright band — too soon and it stays soft, too long and it cracks
              </div>
            </div>
          </div>
        )}

        {phase === "temper" && (
          <div className="w-full max-w-[620px]">
            <div className="relative h-[130px] w-full">
              <WeaponRender arch={billetArch(arch)} steelOnly colour={TEMPER_COLOURS[ti].css} className="h-full w-full" polish={0.5} />
              <div
                className="absolute inset-0 anim-flicker"
                style={{ background: `radial-gradient(50% 60% at 50% 50%, ${TEMPER_COLOURS[ti].css}33, transparent)` }}
              />
            </div>
            <div className="mt-4 space-y-2">
              {TEMPER_COLOURS.map((c, i) => (
                <button
                  key={c.name}
                  onClick={() => {
                    setTi(i);
                    sfx.thud(150);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-sm border px-3 py-1.5 transition",
                    i === ti ? "border-flare/80 bg-white/5" : "border-rust/20 hover:border-flare/40",
                  )}
                >
                  <span className="h-4 w-12 rounded-sm" style={{ background: c.css, boxShadow: `0 0 12px ${c.css}` }} />
                  <span className="flex-1 text-left font-display text-[10px] tracking-[0.14em] text-parch/85">{c.name}</span>
                  <span className="font-mono text-[10px] text-parch/45">{c.temp}°C</span>
                  <span className="w-32 text-right font-body text-[11px] italic text-parch/50">{c.benefit}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-center gap-4">
              <div className="font-body text-[13px] italic text-parch/60">
                {arch.temper === 3
                  ? "The pattern wants a blade that flexes and comes back."
                  : arch.temper <= 1
                    ? "The pattern wants a hard, hungry edge."
                    : "The pattern wants a balance of bite and spring."}
              </div>
              <Btn tone="ember" className="px-8" onClick={stopTemper}>
                Hold this colour
              </Btn>
            </div>
          </div>
        )}

        {phase === "report" && (
          <div className="w-full max-w-[520px] text-center">
            <div className="font-display text-[11px] tracking-widest2 text-parch/50 uppercase">Hardening</div>
            <div
              className="font-display text-5xl font-black tracking-widest2"
              style={{ color: GRADE_COLOUR[letter(qScore)], textShadow: "0 0 30px currentColor" }}
            >
              {letter(qScore)}
            </div>
            <div className="mt-4 font-display text-[11px] tracking-widest2 text-parch/50 uppercase">Temper</div>
            <div
              className="font-display text-5xl font-black tracking-widest2"
              style={{ color: GRADE_COLOUR[letter(tScore)], textShadow: "0 0 30px currentColor" }}
            >
              {letter(tScore)}
            </div>
            <p className="mx-auto mt-5 max-w-[420px] font-body text-[14px] italic leading-snug text-parch/60">
              {qScore < 0.5
                ? "It came out of the bath with a dead ringing sound. Parts of it never hardened at all."
                : qScore > 0.85
                  ? "It sang when it left the bath — a clean, even freeze across the whole section."
                  : "Serviceable hardening. The edge will tell the truth eventually."}{" "}
              {tScore < 0.6
                ? "The temper was pulled at the wrong colour; the steel is not what it wanted to be."
                : "Tempered true."}
            </p>
            <Btn
              tone="ember"
              className="mt-6 px-10 py-3"
              onClick={() => onDone(qScore, tScore, medium!, ti)}
            >
              To the grindstone
            </Btn>
          </div>
        )}
      </div>

      <div className="col-span-12 flex flex-col gap-3 lg:col-span-4">
        <Panel title="Hardening Notes" className="p-3">
          <p className="font-body text-[13px] italic leading-snug text-parch/60">
            <b className="font-display text-[10px] tracking-widest2 text-flare/80 not-italic">THE BATH</b>
            <br />
            {arch.name} was drawn for <b className="text-flare">{quenchHint.name}</b>. A violent bath
            freezes the steel harder and faster — and cracks it. A slow bath is safe and soft.
          </p>
          <div className="mt-3 space-y-1.5">
            {QUENCHES.map((q) => (
              <div key={q.id} className="flex items-center gap-2 font-mono text-[10px]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: q.colour }} />
                <span className="w-24 text-parch/70">{q.name}</span>
                <span className="flex-1 text-parch/35">
                  {q.id === arch.quench ? "◆ recommended" : `risk ${Math.round(q.crackRisk * 100)}`}
                </span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Temper Notes" className="min-h-0 flex-1 p-3">
          <p className="font-body text-[13px] italic leading-snug text-parch/60">
            Fresh from the quench the blade is glass. It must be re-heated until the surface oxidises
            to the right colour, then stopped. {arch.name} asks for{" "}
            <b className="text-flare">{TEMPER_COLOURS[arch.temper].name}</b> —{" "}
            {TEMPER_COLOURS[arch.temper].benefit}.
          </p>
          <div className="mt-3 flex gap-1">
            {TEMPER_COLOURS.map((c, i) => (
              <div
                key={c.name}
                className={cn(
                  "h-6 flex-1 rounded-sm border",
                  i === arch.temper ? "border-flare" : "border-black/60",
                )}
                style={{ background: c.css, opacity: i === arch.temper ? 1 : 0.5 }}
              />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
