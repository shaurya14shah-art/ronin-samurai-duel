import { useState, useEffect, useRef, useMemo } from "react";
import { Archetype } from '../data/ForgeData';
import { Panel, Btn, Meter, Divider, GradePop } from './ForgeUI';

interface HeatProps {
  arch: Archetype;
  heatsLeft: number;
  onAbort: () => void;
  onDone: (score: number, temp: number, burn: boolean) => void;
}

export default function Heat({ arch, heatsLeft, onAbort, onDone }: HeatProps) {
  const [temp, setTemp] = useState(arch.heat.lo);
  const [pumping, setPumping] = useState(false);
  const [score, setScore] = useState(0);
  const [showGrade, setShowGrade] = useState("");
  const [burn, setBurn] = useState(false);
  const [phase, setPhase] = useState<"heat" | "result">("heat");
  const pumpRef = useRef(0);
  const gradeTimerRef = useRef<NodeJS.Timeout>();

  const targetTemp = arch.heat.lo + (arch.heat.hi - arch.heat.lo) * 0.5;
  const tempDiff = Math.abs(temp - targetTemp);
  const ideal = tempDiff < (arch.heat.hi - arch.heat.lo) * 0.08;

  const getTempColor = (t: number) => {
    if (t > 1350) return "#fef08a";
    if (t > 1150) return "#fb923c";
    if (t > 950) return "#ef4444";
    if (t > 700) return "#991b1b";
    return "#475569";
  };

  const handlePump = () => {
    if (pumping || heatsLeft <= 0) return;
    setPumping(true);
    pumpRef.current = 4;
    const heatGain = 28 + Math.random() * 12;
    setTemp(prev => Math.min(arch.heat.hi + 100, prev + heatGain));
    setScore(prev => Math.max(0, prev - 0.5));
  };

  useEffect(() => {
    if (!pumping) return;
    const interval = setInterval(() => {
      pumpRef.current = Math.max(0, pumpRef.current - 1);
      if (pumpRef.current <= 0) setPumping(false);
    }, 50);
    return () => clearInterval(interval);
  }, [pumping]);

  useEffect(() => {
    if (phase === "heat") {
      const cool = setInterval(() => {
        setTemp(prev => Math.max(arch.heat.lo - 50, prev - 3));
      }, 500);
      return () => clearInterval(cool);
    }
  }, [phase]);

  const confirmHeat = () => {
    if (phase !== "heat") return;
    setPhase("result");
    const accuracy = 1 - tempDiff / (arch.heat.hi - arch.heat.lo) * 2;
    const finalScore = Math.round(Math.max(0, Math.min(100, accuracy * 100)));
    const didBurn = temp > arch.heat.hi;
    setScore(finalScore);
    setBurn(didBurn);
    if (didBurn) setShowGrade("OVERHEAT");
    else if (finalScore >= 90) setShowGrade("PERFECT");
    else if (finalScore >= 70) setShowGrade("GOOD");
    else if (finalScore >= 50) setShowGrade("FAIR");
    else setShowGrade("POOR");
    if (gradeTimerRef.current) clearTimeout(gradeTimerRef.current);
    gradeTimerRef.current = setTimeout(() => {
      onDone(finalScore, temp, didBurn);
    }, 1200);
  };

  if (phase === "result") {
    return (
      <div className="flex flex-col h-full p-5 gap-5 overflow-y-auto items-center justify-center text-center">
        <GradePop text={showGrade} colour={burn ? "#ff6b3d" : score >= 90 ? "#4ade80" : score >= 70 ? "#60a5fa" : "#fbbf24"} />
        <div className="font-body text-lg text-parch/70 mt-4">Final Temp: <span className="font-mono text-flare">{temp}°C</span></div>
        <div className="font-body text-lg text-parch/70">Score: <span className="font-mono text-flare font-bold">{score}/100</span></div>
        {burn && <div className="font-body text-lg text-red-400 mt-2">The steel has burned!</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-5 gap-5 overflow-y-auto">
      <Panel title="HEAT" right={<span className="font-mono text-[10px]">Heats: {heatsLeft}</span>}>
        <div className="px-4 py-3 text-center">
          <div className="font-display text-[13px] tracking-widest2 text-flare/90 uppercase engraved mb-1">
            WORK THE BELLOWS
          </div>
          <div className="font-body text-sm text-parch/60 italic">
            Target: <span className="font-mono text-flare">{targetTemp}°C</span> · Range: <span className="font-mono text-flare">{arch.heat.lo}–{arch.heat.hi}°C</span>
          </div>
        </div>

        <div className="px-4 flex flex-col items-center gap-4">
          <div className="w-48 h-48 relative">
            <svg viewBox="0 0 120 120" className="w-full h-full">
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke="#3a2f2a"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={getTempColor(temp)}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${(temp - arch.heat.lo) / (arch.heat.hi - arch.heat.lo) * 301.6} 301.6`}
                className="transition-all duration-300 -rotate-90"
                style={{ filter: temp > arch.heat.hi ? "drop-shadow(0 0 8px #ff6b3d)" : "none" }}
              />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke="#ff8a3d"
                strokeWidth="2"
                strokeDasharray="4 20"
                strokeDashoffset="0"
              />
              <text x="60" y="55" textAnchor="middle" fontFamily="JetBrains Mono" fontSize="14" fill="#e8d7b5" fontWeight="bold">
                {temp}°C
              </text>
              <text x="60" y="75" textAnchor="middle" fontFamily="JetBrains Mono" fontSize="9" fill="#b9a990">
                Target: {targetTemp}
              </text>
            </svg>
            {pumping && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-16 h-16 border-4 border-flare/30 border-t-flare rounded-full anim-spin-slow" />
              </div>
            )}
          </div>

          <Meter
            value={temp}
            max={arch.heat.hi + 100}
            colour={getTempColor(temp)}
            height={16}
            label="TEMPERATURE"
            right={`${temp}°C`}
          />

          <div className="flex gap-3">
            <Btn
              tone="ember"
              onClick={handlePump}
              disabled={heatsLeft <= 0 || pumping}
              className="flex-1 py-4"
            >
              <span className="inline-flex items-center gap-2">
                PUMP BELLOWS
                {pumping && <span className="anim-pulse">●</span>}
              </span>
            </Btn>
            <Btn tone="iron" onClick={confirmHeat} className="flex-1 py-4">
              CONFIRM HEAT
            </Btn>
          </div>

          <div className="text-center text-[10px] font-mono text-parch/40">
            Heats remaining: {heatsLeft} · Pump raises ~30°C · Cooling: 3°C/0.5s
          </div>
        </div>
      </Panel>

      <div className="flex gap-3 p-5">
        <Btn tone="danger" onClick={onAbort}>Abort</Btn>
      </div>
    </div>
  );
}