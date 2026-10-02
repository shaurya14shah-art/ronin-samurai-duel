import { useState } from "react";
import { ARCHETYPES, Archetype, ORDERS } from "./data";
import { Btn, Panel, StatRow } from "./ui";
import WeaponRender from "./WeaponRender";
import { cn } from "./utils/cn";
import * as sfx from "./sfx";
import { ForgeBackdrop } from "./ForgeApp";

export default function Blueprint({
  onStart,
  coins,
}: {
  onStart: (a: Archetype, order: string | null) => void;
  coins: number;
}) {
  const [sel, setSel] = useState<Archetype>(ARCHETYPES[0]);
  const [order, setOrder] = useState<string | null>(null);
  const [tab, setTab] = useState<"all" | "sword" | "axe">("all");

  const list = ARCHETYPES.filter((a: Archetype) =>
    tab === "all" ? true : tab === "sword" ? a.family === "sword" : a.family !== "sword",
  );
  const act = ORDERS.find((o: any) => o.id === order);

  return (
    <div className="relative flex h-full flex-col">
      <ForgeBackdrop />

      <header className="flex items-end justify-between border-b border-rust/30 bg-gradient-to-b from-black/70 to-transparent px-8 pb-3 pt-5">
        <div>
          <h1 className="font-display text-2xl font-black tracking-widest2 text-flare glow-ember engraved">
            EMBERHOLD SMITHY
          </h1>
          <p className="mt-1 font-body text-[13px] italic text-parch/55">
            Choose your pattern, smith. Every curve you cut into steel is a choice you must live with.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px] text-parch/60">
          <span className="rounded-sm border border-rust/40 bg-black/50 px-2 py-1">◈ {coins}</span>
          <span>ESC · leave</span>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 p-4">
        {/* ------- the rack ------- */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-2 flex items-center gap-2">
            {(["all", "sword", "axe"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  "rounded-sm border px-3 py-1 font-display text-[10px] tracking-widest2 uppercase transition",
                  tab === t
                    ? "border-flare/70 bg-ember/15 text-flare"
                    : "border-rust/30 text-parch/45 hover:text-parch/80",
                )}
              >
                {t === "all" ? "All Patterns" : t === "sword" ? "Swords" : "Axes & Hammers"}
              </button>
            ))}
            <span className="ml-auto font-mono text-[10px] text-parch/35">
              {list.length} patterns · click to inspect
            </span>
          </div>

          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-2 overflow-y-auto pr-1 xl:grid-cols-2">
            {list.map((a: Archetype) => {
              const on = a.id === sel.id;
              return (
                <button
                  key={a.id}
                  onMouseEnter={() => sfx.thud(140)}
                  onClick={() => {
                    setSel(a);
                    sfx.shing();
                  }}
                  className={cn(
                    "panel group relative overflow-hidden rounded-sm px-3 py-1.5 text-left transition-all duration-300",
                    on ? "border-flare/70 shadow-[0_0_30px_-6px_rgba(255,180,92,0.55)]" : "hover:border-flare/40",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-[13px] tracking-[0.14em] text-parch">{a.name}</span>
                      <span className="font-body text-[15px] leading-none text-flare/50">{a.kanji}</span>
                      <span className="font-mono text-[9px] text-parch/35">
                        {a.reach}cm · {a.mass}kg
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-body text-[11px] italic text-parch/40">{a.tagline}</span>
                      <span className="flex gap-[2px]">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <span
                            key={i}
                            className={cn(
                              "h-3 w-[3px] skew-x-[-18deg]",
                              i < a.difficulty ? "bg-ember" : "bg-parch/15",
                            )}
                          />
                        ))}
                      </span>
                    </div>
                  </div>
                  <div className="relative mt-0.5 h-[62px] w-full bg-[radial-gradient(60%_120%_at_50%_50%,rgba(255,150,60,0.10),transparent)]">
                    <WeaponRender
                      arch={a}
                      className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]"
                      polish={on ? 0.95 : 0.45}
                      hamon={0.5}
                    />
                  </div>
                  {on && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-flare to-transparent" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ------- detail ------- */}
        <div className="flex w-[330px] shrink-0 flex-col gap-3">
          <Panel title={`${sel.name} · ${sel.kanji}`} right={`TIER ${sel.tier}`} className="flex min-h-0 flex-1 flex-col">
            <div className="relative h-[130px] w-full bg-[radial-gradient(70%_120%_at_50%_60%,rgba(255,150,60,0.14),transparent)]">
              <WeaponRender arch={sel} className="h-full w-full" polish={0.95} hamon={0.7} />
            </div>
            <div className="space-y-1.5 px-4 pb-2">
              <p className="font-body text-[13px] italic leading-snug text-parch/60">{sel.lore}</p>
              <div className="mt-2 space-y-1.5">
                <StatRow label="Cut" value={sel.base.cut} colour="#e2725b" />
                <StatRow label="Thrust" value={sel.base.thrust} colour="#8fb6d6" />
                <StatRow label="Speed" value={sel.base.speed} colour="#e0c46a" />
                <StatRow label="Poise" value={sel.base.poise} colour="#9ec98a" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-rust/25 pt-2 font-mono text-[10px] text-parch/55">
                <span>Reach <b className="text-parch/90">{sel.reach}cm</b></span>
                <span>Blade <b className="text-parch/90">{sel.bladeLen}cm</b></span>
                <span>Mass <b className="text-parch/90">{sel.mass}kg</b></span>
                <span>Grip <b className="text-parch/90">{sel.twoHand ? "Two-hand" : "One-hand"}</b></span>
                <span>Heats <b className="text-parch/90">{sel.heat.heats}</b></span>
                <span>Folds <b className="text-parch/90">{sel.folds}</b></span>
              </div>
            </div>
          </Panel>

          <Btn
            tone="ember"
            className="w-full py-3 text-[13px]"
            sub={act ? `Commission · ${act.patron} · ◈${act.reward}` : "Free build · no patron"}
            onClick={() => {
              sfx.clang(0.8);
              onStart(sel, order);
            }}
          >
            Take this to the anvil
          </Btn>
        </div>
      </div>

      {/* ------- commission strip ------- */}
      <div className="border-t border-rust/30 bg-gradient-to-t from-black/85 to-black/30 px-4 py-2">
        <div className="mb-1 font-display text-[9px] tracking-widest2 text-flare/60 uppercase">
          Waiting commissions — accept one for a bonus purse
        </div>
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {ORDERS.map((o: any) => {
            const on = order === o.id;
            const req = Object.entries(o.want)
              .map(([k, v]) => `${k} ${v}`)
              .join(" · ");
            return (
              <button
                key={o.id}
                onClick={() => {
                  setOrder(on ? null : o.id);
                  sfx.thud(160);
                }}
                className={cn(
                  "relative rounded-sm border px-3 py-1.5 text-left transition",
                  on ? "border-flare/70 bg-ember/10" : "border-rust/25 bg-black/40 hover:border-flare/40",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-[10px] tracking-[0.14em] text-parch/90">{o.patron}</span>
                  <span className="font-mono text-[10px] text-flare/70">◈{o.reward}</span>
                </div>
                <div className="truncate font-mono text-[9px] text-parch/40">{req}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
