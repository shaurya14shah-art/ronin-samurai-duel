import { useState, useMemo } from "react";
import { Archetype, ARCHETYPES } from '../data/ForgeData';
import { Panel, Btn, Divider, Rune, ROMAN } from './ForgeUI';

interface BlueprintProps {
  onStart: (arch: Archetype, order: string | null) => void;
  coins: number;
}

export default function Blueprint({ onStart, coins }: BlueprintProps) {
  const [picked, setPicked] = useState<Archetype | null>(null);

  const affordable = useMemo(() => ARCHETYPES.filter(a => a.tier * 300 <= coins), [coins]);

  return (
    <div className="flex flex-col h-full p-5 gap-5 overflow-y-auto">
      <Panel title="BLUEPRINT" right={<span className="font-mono text-[10px]">◈ {coins}</span>}>
        <div className="px-4 py-3 text-center">
          <div className="font-display text-[13px] tracking-widest2 text-flare/90 uppercase engraved mb-1">
            SELECT A PATTERN
          </div>
          <div className="font-body text-sm text-parch/60 italic">
            Each pattern dictates the soul of the blade. Choose wisely.
          </div>
        </div>

        <Divider label="AVAILABLE" />

        <div className="px-4 grid grid-cols-2 md:grid-cols-4 gap-3 max-h-[400px] overflow-y-auto">
          {affordable.map((arch, idx) => (
            <button
              key={arch.id}
              onClick={() => setPicked(arch)}
              className={`
                p-3 rounded border text-left transition-all duration-200
                ${picked === arch
                  ? 'border-flare bg-ember/25 text-flare shadow-[0_0_18px_-2px_rgba(255,180,92,0.9)]'
                  : 'border-rust/25 text-parch/70 hover:border-flare/50 hover:bg-iron/30'
                }
              `}
            >
              <div className="flex items-baseline gap-1 mb-1">
                <span className="font-display text-[11px] font-black tracking-widest text-flare">{arch.kanji}</span>
                <span className="font-mono text-[9px] text-parch/40">/ {arch.name}</span>
              </div>
              <div className="text-[10px] text-parch/50 mb-2">{arch.tagline}</div>
              <div className="flex items-center gap-1.5 text-[9px] font-mono text-parch/40">
                <span>Tier {ROMAN[arch.tier - 1]}</span>
                <span>Diff {arch.difficulty}/5</span>
                <span>{arch.folds} folds</span>
              </div>
            </button>
          ))}
        </div>

        {picked && (
          <Panel className="mt-3" title="PATTERN DETAILS">
            <div className="px-4 py-3 space-y-2">
              <div className="font-body text-sm text-parch/70 italic">{picked.lore}</div>
              <Divider />
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                <div><span className="text-parch/50">Reach:</span> <span className="text-parch">{picked.reach} cm</span></div>
                <div><span className="text-parch/50">Blade:</span> <span className="text-parch">{picked.bladeLen} cm</span></div>
                <div><span className="text-parch/50">Width:</span> <span className="text-parch">{picked.width} cm</span></div>
                <div><span className="text-parch/50">Sori:</span> <span className="text-parch">{picked.sori} cm</span></div>
                <div><span className="text-parch/50">Edge:</span> <span className="text-parch">{picked.edge}</span></div>
                <div><span className="text-parch/50">Tip:</span> <span className="text-parch">{picked.tip}</span></div>
                <div><span className="text-parch/50">Fuller:</span> <span className="text-parch">{picked.fuller ? "Yes" : "No"}</span></div>
                <div><span className="text-parch/50">Mass:</span> <span className="text-parch">{picked.mass} kg</span></div>
              </div>
              <Divider />
              <div className="grid grid-cols-4 gap-2 text-[10px] font-mono">
                <StatRow label="CUT" value={picked.base.cut} max={100} colour="#ff6b3d" />
                <StatRow label="THRUST" value={picked.base.thrust} max={100} colour="#ff6b3d" />
                <StatRow label="SPEED" value={picked.base.speed} max={100} colour="#4ade80" />
                <StatRow label="POISE" value={picked.base.poise} max={100} colour="#60a5fa" />
              </div>
              <Divider />
              <div className="text-[10px] font-mono text-parch/60 space-y-1">
                <div>Heat: <span className="text-flare">{picked.heat.lo}–{picked.heat.hi}°C</span> · {picked.heat.heats} heats · {picked.heat.strikes} strikes</div>
                <div>Quench: <span className="text-cyan-400">{picked.quench}</span> · Temper: <span className="text-amber-400">{["Pale Straw", "Straw Gold", "Bronze Brown", "Purple Blue", "Slate Blue"][picked.temper]}</span></div>
              </div>
            </div>
          </Panel>
        )}
      </Panel>

      <div className="flex gap-3 p-5">
        <Btn tone="ghost" onClick={() => onStart(null!, null)} disabled>
          Back
        </Btn>
        <Btn tone={picked ? "ember" : "ghost"} onClick={() => picked && onStart(picked, null)} disabled={!picked}>
          Begin Forging
        </Btn>
      </div>
    </div>
  );
}

function StatRow({ label, value, max = 100, colour = "#e0b06a" }: { label: string; value: number; max?: number; colour?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 font-display text-[9px] tracking-[0.18em] text-parch/55 uppercase">{label}</span>
      <div className="relative h-[7px] flex-1 overflow-hidden rounded-sm bg-black/60">
        <div
          className="h-full transition-[width] duration-700"
          style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: `linear-gradient(90deg,${colour}44,${colour})`, boxShadow: `0 0 8px ${colour}66` }}
        />
        <div className="absolute inset-0 flex justify-between px-[1px] opacity-30">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="h-full w-px bg-black" />
          ))}
        </div>
      </div>
      <span className="w-8 shrink-0 text-right font-mono text-[11px] text-parch/90">{value}</span>
    </div>
  );
}