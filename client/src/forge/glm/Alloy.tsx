import { useMemo, useState } from "react";
import { INGOTS, Ingot } from "./data";
import { blendOf } from "./engine";
import { Btn, Panel } from "./ui";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { burst, emberAt } from "./ParticleLayer";

function Dial({ label, value, colour, hint }: { label: string; value: number; colour: string; hint: string }) {
  const a = -120 + value * 240;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 60 44" className="h-11 w-14 shrink-0">
        <path d="M8,38 A22,22 0 0 1 52,38" fill="none" stroke="rgba(0,0,0,0.6)" strokeWidth="7" strokeLinecap="round" />
        <path
          d="M8,38 A22,22 0 0 1 52,38"
          fill="none"
          stroke={colour}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${value * 69} 200`}
          style={{ filter: `drop-shadow(0 0 4px ${colour})`, transition: "stroke-dasharray .5s" }}
        />
        <g style={{ transform: `rotate(${a}deg)`, transformOrigin: "30px 38px", transition: "transform .5s cubic-bezier(.3,1.5,.5,1)" }}>
          <line x1="30" y1="38" x2="30" y2="13" stroke="#f0dcc0" strokeWidth="1.6" />
        </g>
        <circle cx="30" cy="38" r="2.6" fill="#2a1c12" stroke="#c9a06a" strokeWidth="0.8" />
      </svg>
      <div className="min-w-0">
        <div className="font-display text-[9px] tracking-widest2 text-parch/55 uppercase">{label}</div>
        <div className="font-mono text-[13px]" style={{ color: colour }}>
          {Math.round(value * 100)}
        </div>
        <div className="truncate font-body text-[11px] italic text-parch/35">{hint}</div>
      </div>
    </div>
  );
}

function verdict(list: Ingot[]) {
  if (!list.length) return { text: "The crucible sits cold and empty.", tone: "#8a7a68" };
  const b = blendOf(list);
  if (b.carbon < 0.5) return { text: "Iron, hardly steel. It will bend before it bites.", tone: "#c9a06a" };
  if (b.carbon > 1.5) return { text: "Nearly glass. It will chip on the first parry.", tone: "#e2725b" };
  if (b.hardness > 0.78 && b.toughness < 0.55)
    return { text: "A razor with a death wish. Superb edge, brittle heart.", tone: "#e0c46a" };
  if (b.toughness > 0.78 && b.hardness < 0.45)
    return { text: "Tough as a boot sole, and about as sharp.", tone: "#c9a06a" };
  if (b.hardness > 0.6 && b.toughness > 0.6)
    return { text: "A fine balance. This charge will make a real weapon.", tone: "#9ec98a" };
  return { text: "Workable charge. Nothing remarkable, nothing fatal.", tone: "#c9c0ae" };
}

export default function Alloy({
  picked,
  setPicked,
  onDone,
}: {
  picked: string[];
  setPicked: (v: string[]) => void;
  onDone: () => void;
}) {
  const [pouring, setPouring] = useState(false);
  const [hover, setHover] = useState<Ingot | null>(null);
  const list = useMemo(() => picked.map((id) => INGOTS.find((i) => i.id === id)!).filter(Boolean), [picked]);
  const b = blendOf(list);
  const v = verdict(list);

  const molten = list.length
    ? `rgb(${Math.round(
        list.reduce((s, i) => s + parseInt(i.colour.slice(1, 3), 16), 0) / list.length,
      )},${Math.round(
        list.reduce((s, i) => s + parseInt(i.colour.slice(3, 5), 16), 0) / list.length,
      )},${Math.round(list.reduce((s, i) => s + parseInt(i.colour.slice(5, 7), 16), 0) / list.length)})`
    : "#3a2a1e";

  const toggle = (id: string, e: React.MouseEvent) => {
    if (picked.includes(id)) {
      setPicked(picked.filter((p) => p !== id));
      sfx.thud(180);
    } else if (picked.length < 4) {
      setPicked([...picked, id]);
      sfx.clang(0.45);
      burst(e.clientX, e.clientY - 20, 8, 0.5, 30);
    } else {
      sfx.fail();
    }
  };

  const pour = () => {
    if (list.length < 2) {
      sfx.fail();
      return;
    }
    setPouring(true);
    sfx.hiss(1.4);
    const r = (document.querySelector("[data-cruc]") as HTMLElement)?.getBoundingClientRect();
    if (r) {
      for (let i = 0; i < 40; i++) {
        setTimeout(() => {
          burst(r.left + r.width / 2 + (Math.random() - 0.5) * 60, r.top + r.height * 0.55, 4, 1.3, 26);
          emberAt(r.left + r.width / 2 + (Math.random() - 0.5) * 80, r.top + r.height * 0.4);
        }, i * 26);
      }
    }
    setTimeout(onDone, 1300);
  };

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      {/* ---------- ingot rack ---------- */}
      <Panel title="Stock Rack · choose up to four charges" className="col-span-12 flex flex-col lg:col-span-5">
        <div className="grid grid-cols-2 gap-2 overflow-y-auto p-3">
          {INGOTS.map((i) => {
            const n = picked.filter((p) => p === i.id).length;
            const on = n > 0;
            return (
              <button
                key={i.id}
                onClick={(e) => toggle(i.id, e)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                className={cn(
                  "group relative flex items-center gap-3 overflow-hidden rounded-sm border p-2 text-left transition-all duration-200",
                  on ? "border-flare/70 bg-ember/10" : "border-rust/25 bg-black/40 hover:border-flare/40 hover:bg-black/20",
                )}
              >
                <span
                  className="h-9 w-7 shrink-0 skew-x-[-14deg] rounded-[2px] transition-transform duration-200 group-hover:scale-110"
                  style={{
                    background: `linear-gradient(160deg,${i.colour}ee,${i.colour}55 55%,#0a0a0a)`,
                    boxShadow: on ? `0 0 16px ${i.colour}88, inset 0 1px 0 #fff8` : "inset 0 1px 0 #fff4",
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1">
                    <span className="truncate font-display text-[11px] tracking-[0.1em] text-parch">{i.name}</span>
                    <span className="text-[13px] leading-none text-flare/40">{i.kanji}</span>
                  </span>
                  <span className="block font-mono text-[9px] text-parch/45">
                    C {i.carbon.toFixed(2)}% · H{Math.round(i.hardness * 100)} · T{Math.round(i.toughness * 100)}
                  </span>
                  {on && <span className="font-mono text-[9px] text-flare/80">×{n} in charge</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="border-t border-rust/25 bg-black/40 px-3 py-2 font-body text-[12px] italic text-parch/55">
          {hover ? (
            <>
              <b className="font-display text-[10px] tracking-widest2 text-flare/80 uppercase not-italic">
                {hover.name}
              </b>
              <br />
              {hover.blurb}
            </>
          ) : (
            "Charge the crucible. Two to four ingots — what you melt becomes what you swing."
          )}
        </div>
      </Panel>

      {/* ---------- crucible ---------- */}
      <div className="relative col-span-12 flex flex-col items-center justify-center lg:col-span-4">
        <div data-cruc className="relative h-full w-full">
          <svg viewBox="0 0 200 260" className="h-full w-full">
            <defs>
              <radialGradient id="moltenG" cx="50%" cy="30%">
                <stop offset="0%" stopColor="#fff3c0" />
                <stop offset="45%" stopColor={molten} />
                <stop offset="100%" stopColor="#4a1c05" />
              </radialGradient>
              <linearGradient id="crucG" x1="0" x2="1">
                <stop offset="0%" stopColor="#241812" />
                <stop offset="45%" stopColor="#4b3526" />
                <stop offset="100%" stopColor="#170f0a" />
              </linearGradient>
              <filter id="crucBlur">
                <feGaussianBlur stdDeviation="4" />
              </filter>
            </defs>
            {/* heat bloom */}
            <ellipse cx="100" cy="120" rx="86" ry="96" fill="#ff7b1a" opacity={0.1 + list.length * 0.05} filter="url(#crucBlur)" className="anim-flicker" />
            {/* crucible body */}
            <path d="M46,54 L154,54 L140,196 Q100,214 60,196 Z" fill="url(#crucG)" stroke="#6b4a2c" strokeWidth="1.6" />
            <path d="M46,54 L154,54 L152,66 L48,66 Z" fill="#5c422c" />
            {/* molten surface */}
            <ellipse cx="100" cy="72" rx="49" ry="11" fill="url(#moltenG)" className={pouring ? "anim-flicker" : "anim-breathe"} />
            <ellipse cx="100" cy="72" rx="30" ry="5" fill="#fff3c0" opacity="0.5" filter="url(#crucBlur)" />
            {/* riveted bands */}
            {[100, 140, 175].map((y) => (
              <g key={y}>
                <line x1={52 + (y - 54) * 0.16} y1={y} x2={148 - (y - 54) * 0.16} y2={y} stroke="#1a1009" strokeWidth="3" opacity="0.7" />
                <circle cx={58 + (y - 54) * 0.18} cy={y} r="1.8" fill="#8a6a3a" />
                <circle cx={142 - (y - 54) * 0.18} cy={y} r="1.8" fill="#8a6a3a" />
              </g>
            ))}
            {/* pour stream */}
            {pouring && (
              <path d="M100,72 Q100,150 100,240" stroke="#ffb347" strokeWidth="9" strokeLinecap="round" opacity="0.9" filter="url(#crucBlur)" />
            )}
          </svg>
          <div className="absolute inset-x-0 bottom-2 flex flex-col items-center gap-2">
            <div className="font-display text-[10px] tracking-widest2 text-flare/70 uppercase engraved">
              {list.length ? `${list.length} charges · ${list.map((i) => i.kanji).join(" ")}` : "Empty crucible"}
            </div>
            <Btn tone="ember" disabled={list.length < 2 || pouring} onClick={pour} className="px-8 py-2.5">
              {pouring ? "Pouring…" : "Seal & melt"}
            </Btn>
          </div>
        </div>
      </div>

      {/* ---------- analysis ---------- */}
      <Panel title="Charge Analysis" className="col-span-12 flex flex-col justify-between p-4 lg:col-span-3">
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex justify-between font-display text-[9px] tracking-widest2 uppercase">
              <span className="text-parch/55">Carbon</span>
              <span className="font-mono text-parch/90">{b.carbon.toFixed(2)}%</span>
            </div>
            <div className="relative h-3 overflow-hidden rounded-sm bg-black/60">
              <div className="absolute inset-y-0" style={{ left: "32%", width: "30%", background: "rgba(158,201,138,0.28)", borderLeft: "1px solid #9ec98a", borderRight: "1px solid #9ec98a" }} />
              <div className="absolute inset-y-0 w-[3px] bg-[#ffe3a0] shadow-[0_0_10px_#ffe3a0] transition-all duration-500" style={{ left: `${Math.min(97, (b.carbon / 2) * 100)}%` }} />
              <div className="absolute inset-0 flex justify-between opacity-25">
                {Array.from({ length: 10 }).map((_, i) => (
                  <span key={i} className="h-full w-px bg-black" />
                ))}
              </div>
            </div>
            <div className="mt-0.5 flex justify-between font-mono text-[8px] text-parch/35">
              <span>iron</span>
              <span className="text-[#9ec98a]">blade steel</span>
              <span>glass</span>
            </div>
          </div>

          <Dial label="Hardness" value={b.hardness} colour="#e0a86a" hint="edge holding, cutting power" />
          <Dial label="Toughness" value={b.toughness} colour="#8fbf8f" hint="resists chipping & snapping" />
          <Dial label="Density" value={b.density} colour="#9ab6d6" hint="heavier steel swings slower" />

          <div className="rounded-sm border border-rust/25 bg-black/45 p-2">
            <div className="font-display text-[9px] tracking-widest2 text-flare/70 uppercase">Smith's eye</div>
            <p className="mt-1 font-body text-[12px] italic leading-snug" style={{ color: v.tone }}>
              {v.text}
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
