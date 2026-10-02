import { useEffect, useRef, useState } from "react";
import { Archetype, GUARDS, GRIPS, POMMELS, Part } from "./data";
import { Evaluation } from "./engine";
import { Btn, Panel, StatRow } from "./ui";
import WeaponRender from "./WeaponRender";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { shing } from "./sfx";

function PartRow({
  title,
  list,
  value,
  onChange,
}: {
  title: string;
  list: Part[];
  value: string;
  onChange: (id: string) => void;
}) {
  const cur = list.find((p) => p.id === value)!;
  return (
    <div className="rounded-sm border border-rust/25 bg-black/35 p-2">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="font-display text-[10px] tracking-widest2 text-flare/80 uppercase">{title}</span>
        <span className="font-mono text-[9px] text-parch/45">{cur.mass}g · poise +{cur.poise}</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {list.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              onChange(p.id);
              sfx.thud(170);
            }}
            title={p.blurb}
            className={cn(
              "relative h-11 w-11 shrink-0 overflow-hidden rounded-sm border transition-all",
              p.id === value ? "border-flare shadow-[0_0_16px_-2px_rgba(255,196,107,0.8)]" : "border-rust/30 hover:border-flare/50",
            )}
            style={{ background: `linear-gradient(150deg,${p.colour},${p.accent}44 60%,#0a0908)` }}
          >
            <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: p.accent, opacity: p.id === value ? 1 : 0.4 }} />
          </button>
        ))}
      </div>
      <p className="mt-1 font-body text-[12px] italic leading-snug text-parch/50">
        <b className="font-display text-[9px] tracking-[0.14em] text-parch/70 not-italic">{cur.name}</b> — {cur.blurb}
      </p>
    </div>
  );
}

export default function Hilt({
  arch,
  parts,
  setParts,
  balance,
  setBalance,
  name,
  setName,
  profile,
  colour,
  ev,
  onDone,
}: {
  arch: Archetype;
  parts: { guard: string; grip: string; pommel: string };
  setParts: (p: { guard: string; grip: string; pommel: string }) => void;
  balance: number;
  setBalance: (v: number) => void;
  name: string;
  setName: (v: string) => void;
  profile: number[];
  colour: string;
  ev: Evaluation;
  onDone: () => void;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef(false);
  const [hint, setHint] = useState<string | null>(null);
  const guard = GUARDS.find((g) => g.id === parts.guard)!;
  const grip = GRIPS.find((g) => g.id === parts.grip)!;
  const pommel = POMMELS.find((g) => g.id === parts.pommel)!;

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!dragRef.current || !railRef.current) return;
      const r = railRef.current.getBoundingClientRect();
      setBalance(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
    };
    const up = () => (dragRef.current = false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [setBalance]);

  return (
    <div className="grid h-full grid-cols-12 gap-4 p-4">
      {/* ------- the bench ------- */}
      <div className="col-span-12 flex flex-col justify-center gap-4 lg:col-span-7">
        <div className="relative flex h-[46%] min-h-[190px] items-center justify-center">
          <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_50%,rgba(255,150,60,0.13),transparent)]" />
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
            polish={0.95}
            hamon={ev.hamon}
            balance={ev.stats.pob / arch.bladeLen}
            showBalance
            engraving={name}
            className="h-full w-full drop-shadow-[0_18px_28px_rgba(0,0,0,0.75)]"
          />
        </div>

        {/* balance rail */}
        <div className="rounded-sm border border-rust/25 bg-black/40 p-3">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-display text-[10px] tracking-widest2 text-flare/80 uppercase">
              Counterweight · point of balance
            </span>
            <span className="font-mono text-[10px] text-parch/60">
              {ev.stats.pob} cm from the guard
            </span>
          </div>
          <div
            ref={railRef}
            onPointerDown={(e) => {
              dragRef.current = true;
              const r = railRef.current!.getBoundingClientRect();
              setBalance(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
              sfx.thud(150);
            }}
            className="relative h-9 cursor-ew-resize select-none"
          >
            <div className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full bg-gradient-to-r from-[#2a1c12] via-[#5c4430] to-[#2a1c12] shadow-[inset_0_1px_3px_#000]" />
            {Array.from({ length: 11 }).map((_, i) => (
              <span
                key={i}
                className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-parch/25"
                style={{ left: `${i * 10}%` }}
              />
            ))}
            <div
              className="absolute top-1/2 h-8 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-sm border border-flare/70 bg-gradient-to-b from-[#8a6a3a] to-[#3a2412] shadow-[0_0_18px_-2px_rgba(255,196,107,0.9)]"
              style={{ left: `${balance * 100}%` }}
            >
              <span className="absolute inset-x-1 top-1/2 h-px -translate-y-1/2 bg-flare/70" />
            </div>
            <span className="absolute -top-1 left-0 font-mono text-[9px] text-parch/30">blade-heavy</span>
            <span className="absolute -top-1 right-0 font-mono text-[9px] text-parch/30">hand-heavy</span>
          </div>
          <div className="mt-2 flex gap-4 font-mono text-[10px] text-parch/50">
            <span>handling <b className="text-parch/90">{ev.stats.handling}</b></span>
            <span>speed <b className="text-parch/90">{ev.stats.speed}</b></span>
            <span>mass <b className="text-parch/90">{ev.stats.mass.toFixed(2)} kg</b></span>
            <span>poise <b className="text-parch/90">{ev.stats.poise}</b></span>
          </div>
        </div>
      </div>

      {/* ------- parts ------- */}
      <div className="col-span-12 flex flex-col gap-2.5 overflow-y-auto lg:col-span-5">
        <PartRow title="Guard" list={GUARDS} value={parts.guard} onChange={(v) => setParts({ ...parts, guard: v })} />
        <PartRow title="Grip" list={GRIPS} value={parts.grip} onChange={(v) => setParts({ ...parts, grip: v })} />
        <PartRow title="Pommel" list={POMMELS} value={parts.pommel} onChange={(v) => setParts({ ...parts, pommel: v })} />

        <div className="rounded-sm border border-rust/25 bg-black/40 p-3">
          <div className="mb-1.5 font-display text-[10px] tracking-widest2 text-flare/80 uppercase">
            Inscription
          </div>
          <input
            value={name}
            maxLength={18}
            onChange={(e) => setName(e.target.value)}
            onFocus={() => setHint("Strike the tang with the maker's mark.")}
            onBlur={() => setHint(null)}
            placeholder="Name the blade…"
            className="w-full rounded-sm border border-rust/30 bg-black/60 px-3 py-2 font-display text-[13px] tracking-[0.14em] text-parch outline-none placeholder:text-parch/25 focus:border-flare/70"
          />
          <p className="mt-1 font-body text-[12px] italic text-parch/45">
            {hint ?? "Leave it blank and the blade goes out unsigned."}
          </p>
        </div>

        <Panel title="Finished Weapon" className="p-3">
          <div className="space-y-1.5">
            <StatRow label="Cut" value={ev.stats.cut} colour="#e2725b" />
            <StatRow label="Thrust" value={ev.stats.thrust} colour="#8fb6d6" />
            <StatRow label="Speed" value={ev.stats.speed} colour="#e0c46a" />
            <StatRow label="Poise" value={ev.stats.poise} colour="#9ec98a" />
            <StatRow label="Durability" value={ev.stats.durability} colour="#c9a06a" />
            <StatRow label="Keenness" value={ev.stats.keen} colour="#cfd6de" />
          </div>
        </Panel>

        <Btn
          tone="ember"
          className="w-full py-3 text-[12px]"
          onClick={() => {
            shing();
            onDone();
          }}
        >
          Take it off the bench
        </Btn>
      </div>
    </div>
  );
}
