import { useEffect, useRef, useState } from "react";
import { Archetype } from "./data";
import { GRADE_COLOUR, letter } from "./engine";
import { billetArch } from "./state";
import { Btn, Panel } from "./ui";
import WeaponRender from "./WeaponRender";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst } from "./ParticleLayer";

const SEGS = 44;
const PASSES = 3;

export default function Grind({
  arch,
  onDone,
}: {
  arch: Archetype;
  onDone: (grade: number) => void;
}) {
  const [pos, setPos] = useState(0);
  const [pressure, setPressure] = useState(0.25);
  const [pass, setPass] = useState(0);
  const [cov, setCov] = useState<number[]>(Array(SEGS).fill(0));
  const [burn, setBurn] = useState(0);
  const [held, setHeld] = useState(false);

  const heldRef = useRef(false);
  const pressureRef = useRef(0.25);
  const covRef = useRef<number[]>(Array(SEGS).fill(0));
  const burnRef = useRef(0);
  const posRef = useRef(0);
  const passRef = useRef(0);
  const tRef = useRef(0);
  const doneRef = useRef(false);

  const bandCentre = 0.52 + 0.26 * Math.sin(tRef.current * 0.75 + passRef.current * 1.7);
  const bandHalf = Math.max(0.13, 0.2 - passRef.current * 0.028);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let sparkT = 0;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      tRef.current += dt / 1000;
      posRef.current += dt / 3600;
      if (posRef.current >= 1) {
        posRef.current = 0;
        if (passRef.current + 1 >= PASSES) {
          if (!doneRef.current) {
            doneRef.current = true;
            const g = Math.max(
              0,
              Math.min(1, covRef.current.reduce((s, v) => s + v, 0) / SEGS - burnRef.current * 0.22),
            );
            setTimeout(() => onDone(g), 400);
          }
        } else {
          passRef.current += 1;
          setPass(passRef.current);
          sfx.thud(140);
        }
      }
      const cur = pressureRef.current;
      const p = heldRef.current ? cur + (0.95 - cur) * (dt / 380) : cur - dt / 340;
      const np = Math.max(0.02, Math.min(1.05, p));
      pressureRef.current = np;

      const centre = 0.52 + 0.26 * Math.sin(tRef.current * 0.75 + passRef.current * 1.7);
      const half = Math.max(0.13, 0.2 - passRef.current * 0.028);
      const inBand = np >= centre - half && np <= centre + half;

      if (inBand && heldRef.current) {
        const i = Math.floor(posRef.current * (SEGS - 1));
        if (covRef.current[i] < 1) {
          covRef.current[i] = Math.min(1, covRef.current[i] + dt / 230);
          setCov([...covRef.current]);
          sparkT += dt;
          if (sparkT > 90) {
            sparkT = 0;
            const el = document.getElementById("grindstone");
            const r = el?.getBoundingClientRect();
            if (r) burst(r.left + posRef.current * r.width, r.top + r.height * 0.42, 3, 0.8, 200);
          }
        }
      }
      if (np > 0.94 && heldRef.current) {
        burnRef.current = Math.min(1, burnRef.current + dt / 2600);
        setBurn(burnRef.current);
      }
      setPressure(np);
      setPos(posRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const d = () => {
      heldRef.current = true;
      setHeld(true);
    };
    const u = () => {
      heldRef.current = false;
      setHeld(false);
    };
    const k = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        if (e.type === "keydown") d();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "Space") u();
    };
    window.addEventListener("keydown", k);
    window.addEventListener("keyup", ku);
    window.addEventListener("pointerdown", d);
    window.addEventListener("pointerup", u);
    return () => {
      window.removeEventListener("keydown", k);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("pointerdown", d);
      window.removeEventListener("pointerup", u);
    };
  }, []);

  const covered = cov.reduce((s, v) => s + v, 0) / SEGS;
  const centre = bandCentre;
  const half = bandHalf;
  const billet = billetArch(arch);

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-8">
        <div
          id="grindstone"
          className="relative h-[240px] w-full max-w-[720px] select-none rounded-sm border border-rust/25 bg-[radial-gradient(70%_90%_at_50%_50%,rgba(90,60,30,0.35),rgba(0,0,0,0.75))]"
        >
          <WeaponRender
            arch={billet}
            steelOnly
            polish={0.25 + covered * 0.75}
            hamon={0.4 + covered * 0.4}
            colour={covered > 0.6 ? "#cfd6de" : "#8f959c"}
            className="absolute inset-0 h-full w-full"
          />
          {/* the moving contact point */}
          <div
            className="pointer-events-none absolute top-0 h-full w-[3px]"
            style={{
              left: `${pos * 100}%`,
              background: "linear-gradient(to bottom, transparent, #fff 45%, transparent)",
              boxShadow: "0 0 18px #ffdca0",
              opacity: 0.85,
            }}
          />
          {/* edge coverage strip */}
          <div className="absolute inset-x-6 bottom-3 flex h-2 gap-[1px]">
            {cov.map((v, i) => (
              <span
                key={i}
                className="h-full flex-1 rounded-[1px] transition-colors"
                style={{
                  background: `rgba(255,214,140,${0.1 + v * 0.9})`,
                  boxShadow: v > 0.6 ? "0 0 6px rgba(255,200,120,0.8)" : undefined,
                }}
              />
            ))}
          </div>
          <div className="absolute inset-x-6 bottom-0 text-center font-mono text-[8px] text-parch/35">
            edge coverage {Math.round(covered * 100)}%
          </div>
          {burn > 0.06 && (
            <div className="absolute right-3 top-3 rounded-sm border border-blood/60 bg-black/70 px-2 py-1 font-display text-[9px] tracking-widest2 text-[#ff9a7a] uppercase anim-flicker">
              ⚠ burning the edge
            </div>
          )}
        </div>

        {/* pressure gauge */}
        <div className="mt-4 w-full max-w-[720px]">
          <div className="relative h-10 overflow-hidden rounded-sm border border-rust/30 bg-black/70">
            <div
              className="absolute inset-y-0 border-x border-[#9ec98a]/70 bg-[#9ec98a]/15"
              style={{ left: `${(centre - half) * 100}%`, width: `${half * 2 * 100}%` }}
            />
            <div className="absolute inset-y-0 right-0 bg-gradient-to-l from-[#e2725b]/40 to-transparent" style={{ width: "8%" }} />
            <div
              className="absolute inset-y-0 w-[3px] bg-white shadow-[0_0_12px_#fff]"
              style={{ left: `${Math.min(99, pressure * 100)}%` }}
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-3 font-mono text-[9px] text-parch/35">
              <span>too light — no metal comes off</span>
              <span style={{ color: pressure > 0.94 ? "#ff8a6a" : "#9ec98a" }}>
                {pressure > 0.94 ? "BURNING" : held ? "grinding" : "lifted"}
              </span>
              <span>too hard — you are burning the steel</span>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-center gap-3">
            <div className="font-mono text-[11px] text-parch/50">
              pass <b className="text-flare">{Math.min(pass + 1, PASSES)}</b> / {PASSES}
            </div>
            <div className={cn("font-display text-[11px] tracking-widest2 uppercase", held ? "text-flare anim-breathe" : "text-parch/35")}>
              {held ? "pressing" : "hold to press the bevel to the stone"}
            </div>
          </div>
        </div>
      </div>

      <div className="col-span-12 flex flex-col gap-3 lg:col-span-4">
        <Panel title="Grindstone" className="p-3">
          <p className="font-body text-[13px] italic leading-snug text-parch/60">
            Three passes: rough stone, fine stone, strop. Keep the bevel pressed inside the green
            band as the contact point runs tang to point. Lift and nothing comes off; bear down and
            you draw the temper right out of the edge.
          </p>
          <div className="mt-3 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[9px] tracking-widest2 text-parch/50 uppercase">Keenness</span>
              <span className="font-mono text-[12px] text-flare">{Math.round(covered * 100)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full transition-[width] duration-150"
                style={{ width: `${covered * 100}%`, background: "linear-gradient(90deg,#6a4a20,#ffd479)", boxShadow: "0 0 10px #ffd47988" }}
              />
            </div>
          </div>

        </Panel>

        <Panel title="Grading" className="min-h-0 flex-1 p-3">
          <div className="flex items-end justify-between">
            <div
              className="font-display text-4xl font-black tracking-widest2"
              style={{ color: GRADE_COLOUR[letter(covered)], textShadow: "0 0 24px currentColor" }}
            >
              {letter(covered)}
            </div>
            <div className="text-right font-mono text-[10px] text-parch/45">
              <div className={cn(burn > 0.15 && "text-[#e2725b]")}>
                scorch {Math.round(burn * 100)}%
              </div>
              <div>segments {cov.filter((v) => v > 0.5).length}/{SEGS}</div>
            </div>
          </div>
          <div className="mt-3 font-body text-[13px] italic leading-snug text-parch/50">
            {covered < 0.4
              ? "Half the edge never touched the stone. It will bite like a spoon."
              : covered < 0.75
                ? "Coming up. A few dead spots along the bevel."
                : "A bright, even bevel — the stone has done its work."}
          </div>
          <div className="mt-4 flex justify-end">
            <Btn tone="ghost" onClick={() => onDone(Math.max(0, covered - burn * 0.2))}>
              Stop early
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}
