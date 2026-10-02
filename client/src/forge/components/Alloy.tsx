import { useState, useMemo } from "react";
import { INGOTS } from '../data/ForgeData';
import { Panel, Btn, Meter, Divider, Rune } from './ForgeUI';

interface AlloyProps {
  picked: string[];
  setPicked: (v: string[]) => void;
  onDone: () => void;
}

export default function Alloy({ picked, setPicked, onDone }: AlloyProps) {
  const total = picked.length;
  const carbon = useMemo(() => {
    const list = picked.map(id => INGOTS.find(i => i.id === id)!).filter(Boolean);
    if (!list.length) return 0;
    return list.reduce((s, i) => s + i.carbon, 0) / list.length;
  }, [picked]);

  return (
    <div className="flex flex-col h-full p-5 gap-5 overflow-y-auto">
      <Panel title="ALLOY" right={<span className="font-mono text-[10px]">{total}/4 ingots</span>}>
        <div className="px-4 py-3 text-center">
          <div className="font-display text-[13px] tracking-widest2 text-flare/90 uppercase engraved mb-1">
            CHARGE THE CRUCIBLE
          </div>
          <div className="font-body text-sm text-parch/60 italic">
            Blend steels. Hardness cuts. Toughness survives. Density slows.
          </div>
        </div>

        <Meter value={carbon * 100} max={2} colour="#ff8a3d" label="CARBON CONTENT" right={carbon.toFixed(2) + '%'} />
        <Divider label="MATERIALS" />

        <div className="px-4 space-y-2 max-h-[400px] overflow-y-auto">
          {INGOTS.map((mat, idx) => {
            const inBlend = picked.find(id => id === mat.id);
            const ratio = inBlend ? 1 : 0;
            return (
              <button
                key={mat.id}
                onClick={() => {
                  if (inBlend) {
                    setPicked(picked.filter(id => id !== mat.id));
                  } else if (total < 4) {
                    setPicked([...picked, mat.id]);
                  }
                }}
                disabled={!inBlend && total >= 4}
                className={`
                  w-full p-3 rounded border text-left transition-all duration-200 flex items-center gap-3
                  ${inBlend
                    ? 'border-flare bg-ember/15 text-flare'
                    : 'border-rust/25 text-parch/70 hover:border-flare/50 hover:bg-iron/30'
                  }
                  ${!inBlend && total >= 4 ? 'opacity-50 cursor-not-allowed' : ''}
                `}
              >
                <div className="w-10 h-10 rounded border border-rust/30 flex items-center justify-center flex-shrink-0">
                  <Rune n={idx} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="font-display text-[11px] font-black tracking-widest text-flare">{mat.kanji}</span>
                    <span className="font-body text-sm text-parch/80 truncate">{mat.name}</span>
                  </div>
                  <div className="text-[10px] text-parch/50">{mat.blurb}</div>
                  <div className="flex items-center gap-3 mt-1 text-[9px] font-mono text-parch/40">
                    <span>{Math.round(mat.hardness * 100)} HRC</span>
                    <span>{(mat.carbon * 100).toFixed(1)}% C</span>
                    <span>{Math.round(mat.toughness * 100)}% Tough</span>
                  </div>
                </div>
                <div className="text-right font-mono text-[10px]">
                  {inBlend ? <span className="text-flare font-bold">SELECTED</span> : <span className="text-parch/40">+ ADD</span>}
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <div className="flex gap-3 p-5">
        <Btn tone="ghost" onClick={() => setPicked([])}>Clear</Btn>
        <Btn tone={total > 0 ? "ember" : "ghost"} onClick={onDone} disabled={total === 0}>
          Proceed to Heat
        </Btn>
      </div>
    </div>
  );
}