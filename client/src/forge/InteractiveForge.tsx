"use client";

import React, { useState, useEffect, useRef } from "react";
import * as THREE from "three";
import {
  FORGE_MATERIALS,
  computeBlendedMetallurgy,
  MaterialBlendEntry,
  BlendedMetallurgy,
} from "./materials";
import {
  BladeGeometry,
  calculateWeaponPhysics,
  CalculatedWeaponStats,
} from "./physics";
import { createProceduralSwordMesh } from "./mesh-generator";
import { soundEngine } from "../audio/SoundEngine";
import {
  Flame,
  Hammer,
  Shield,
  Sparkles,
  Layers,
  Save,
  RotateCw,
  Crosshair,
  LogOut,
} from "lucide-react";

interface InteractiveForgeProps {
  onWeaponForged?: (weapon: {
    name: string;
    geometry: BladeGeometry;
    metallurgy: BlendedMetallurgy;
    stats: CalculatedWeaponStats;
  }) => void;
  onEnterArena?: (weapon: {
    name: string;
    geometry: BladeGeometry;
    metallurgy: BlendedMetallurgy;
    stats: CalculatedWeaponStats;
  }) => void;
  onClose?: () => void;
}

export default function InteractiveForge({ onWeaponForged, onEnterArena, onClose }: InteractiveForgeProps) {
  const [activeTab, setActiveTab] = useState<"alloy" | "heat" | "hammer" | "quench" | "fittings">("alloy");

  const [weaponName, setWeaponName] = useState("Kagero - Shimmering Heat");
  const [blendEntries, setBlendEntries] = useState<MaterialBlendEntry[]>([
    { materialId: "tamahagane", ratio: 0.7 },
    { materialId: "meteoric_iron", ratio: 0.3 },
  ]);
  const [foldCount, setFoldCount] = useState<number>(10);
  const [temperatureKelvin, setTemperatureKelvin] = useState<number>(1280);
  const [bellowsPumps, setBellowsPumps] = useState<number>(0);
  const [hammerStrikes, setHammerStrikes] = useState<number>(18);
  const [, setIsHammering] = useState<boolean>(false);
  const [, setIsQuenched] = useState<boolean>(true);
  const [isQuenchingAnim, setIsQuenchingAnim] = useState<boolean>(false);

  const [geometry, setGeometry] = useState<BladeGeometry>({
    bladeLength: 74,
    curvature: 1.8,
    baseWidth: 3.2,
    tipWidth: 2.2,
    baseThickness: 0.75,
    tipThickness: 0.45,
    tsukaLength: 26,
    balanceShift: 0.0,
    hamonPattern: "gunome",
    tsubaStyle: "iron_mokko",
    tsukaWrapColor: "charcoal",
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [tatamiCutTest, setTatamiCutTest] = useState<string | null>(null);

  const metallurgy = computeBlendedMetallurgy(blendEntries, foldCount);
  const stats = calculateWeaponPhysics(geometry, metallurgy);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const swordMeshRef = useRef<THREE.Group | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const previousMousePosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    soundEngine.init();
    const width = canvas.parentElement?.clientWidth || 600;
    const height = canvas.parentElement?.clientHeight || 450;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x0a0c10);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 50);
    camera.position.set(0, 0, 1.3);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.6);
    keyLight.position.set(1.5, 2.5, 2.0);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-2.0, 1.0, -1.5);
    scene.add(rimLight);

    const forgeFireLight = new THREE.PointLight(0xf97316, 1.2, 5);
    forgeFireLight.position.set(0, -1.0, 0.5);
    scene.add(forgeFireLight);

    const initialMesh = createProceduralSwordMesh(geometry, metallurgy);
    initialMesh.rotation.y = Math.PI * 0.15;
    initialMesh.rotation.z = Math.PI * 0.05;
    initialMesh.position.set(0, 0, 0);
    scene.add(initialMesh);
    swordMeshRef.current = initialMesh;

    let animationFrameId: number;
    let time = 0;
    const animate = () => {
      time += 0.01;
      animationFrameId = requestAnimationFrame(animate);

      if (swordMeshRef.current && !isDraggingRef.current) {
        swordMeshRef.current.position.y = Math.sin(time) * 0.02;
      }

      forgeFireLight.intensity = 1.0 + Math.sin(time * 5) * 0.2;
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!canvas.parentElement || !renderer || !camera) return;
      const w = canvas.parentElement.clientWidth;
      const h = canvas.parentElement.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;
    if (swordMeshRef.current) {
      sceneRef.current.remove(swordMeshRef.current);
    }
    const newMesh = createProceduralSwordMesh(geometry, metallurgy);
    newMesh.rotation.y = swordMeshRef.current ? swordMeshRef.current.rotation.y : Math.PI * 0.15;
    newMesh.rotation.z = swordMeshRef.current ? swordMeshRef.current.rotation.z : Math.PI * 0.05;
    newMesh.position.set(0, swordMeshRef.current ? swordMeshRef.current.position.y : 0, 0);
    sceneRef.current.add(newMesh);
    swordMeshRef.current = newMesh;
  }, [geometry, metallurgy]);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    previousMousePosition.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !swordMeshRef.current) return;
    const deltaX = e.clientX - previousMousePosition.current.x;
    const deltaY = e.clientY - previousMousePosition.current.y;
    swordMeshRef.current.rotation.y += deltaX * 0.01;
    swordMeshRef.current.rotation.x += deltaY * 0.01;
    previousMousePosition.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handlePumpBellows = () => {
    soundEngine.playAnvilStrike(temperatureKelvin);
    setBellowsPumps((p) => p + 1);
    setTemperatureKelvin((prev) => Math.min(1450, prev + 35));
  };

  const handleHammerStrike = (area: "bevel" | "spine" | "sori" | "tip") => {
    soundEngine.playAnvilStrike(temperatureKelvin);
    setIsHammering(true);
    setTimeout(() => setIsHammering(false), 140);
    setHammerStrikes((s) => s + 1);

    if (area === "bevel") {
      setGeometry((prev) => ({
        ...prev,
        baseThickness: Math.max(0.45, prev.baseThickness - 0.02),
        tipThickness: Math.max(0.28, prev.tipThickness - 0.02),
        baseWidth: Math.min(4.5, prev.baseWidth + 0.04),
      }));
    } else if (area === "spine") {
      setGeometry((prev) => ({
        ...prev,
        baseWidth: Math.max(2.4, prev.baseWidth - 0.03),
        baseThickness: Math.min(1.1, prev.baseThickness + 0.02),
      }));
    } else if (area === "sori") {
      setGeometry((prev) => ({
        ...prev,
        curvature: Math.min(4.2, prev.curvature + 0.15),
      }));
    } else if (area === "tip") {
      setGeometry((prev) => ({
        ...prev,
        bladeLength: Math.min(135, prev.bladeLength + 1.2),
        tipWidth: Math.max(1.6, prev.tipWidth - 0.03),
      }));
    }
  };

  const handleQuench = () => {
    soundEngine.playQuenchSteam();
    setIsQuenchingAnim(true);
    setTimeout(() => {
      setIsQuenchingAnim(false);
      setIsQuenched(true);
      setTemperatureKelvin(300);
    }, 1200);
  };

  const handleTameshigiriTest = () => {
    soundEngine.playSwing(stats.inertia, stats.swingSpeedMs);
    setTimeout(() => {
      soundEngine.playSlashHit(stats.cuttingEfficiency > 75);
      if (stats.cuttingEfficiency >= 85) {
        setTatamiCutTest("Clean Diagonal Bisection! The cut passed silently without resistance.");
      } else if (stats.cuttingEfficiency >= 65) {
        setTatamiCutTest("Solid Cleave. The tatami mat severed with a sharp crack.");
      } else {
        setTatamiCutTest("Glancing Draw. Edge lacked sufficient keenness to sever cleanly.");
      }
    }, 180);
  };

  const handleSaveWeapon = async () => {
    try {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      if (onWeaponForged) {
        onWeaponForged({ name: weaponName, geometry, metallurgy, stats });
      }
    } catch (err) {
      console.error("Save error:", err);
    }
  };

  const getHeatColor = (k: number) => {
    if (k > 1350) return "#fef08a";
    if (k > 1150) return "#fb923c";
    if (k > 950) return "#ef4444";
    if (k > 700) return "#991b1b";
    return "#475569";
  };

  return (
    <div className="fixed inset-0 bg-[#0a0c10] text-stone-300 font-sans z-[9999] flex items-center justify-center overflow-hidden">
      <div className="w-full h-full max-w-[1600px] max-h-[95vh] bg-[#08090c] text-stone-200 flex flex-col font-sans select-none border border-stone-800/80 rounded-2xl shadow-2xl overflow-hidden relative">
        
        {/* Top Atmospheric Header */}
        <header className="absolute top-0 left-0 right-0 px-6 py-4 border-b border-stone-800/80 flex items-center justify-between bg-[#0d0f14]/80 backdrop-blur-md z-10 pointer-events-none">
          <div className="flex items-center gap-4">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-xl font-serif tracking-widest text-stone-200">TATARA SMITHY & FORGE</span>
                <span className="px-1.5 py-0.5 rounded border border-amber-900/50 bg-amber-950/30 text-[9px] font-mono text-amber-500 tracking-widest uppercase">Katana</span>
              </div>
              <span className="text-[9px] font-mono text-stone-500 uppercase tracking-widest mt-1">
                Traditional Metallurgy, Continuous Blade Curvature, Differential Yakiba Clay Tempering
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 pointer-events-auto">
            {onClose && (
              <button
                onClick={onClose}
                className="p-2 rounded bg-stone-900/80 border border-stone-700/50 text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition shadow-sm"
                title="Return to World"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={handleSaveWeapon}
              className="px-4 py-2 rounded bg-amber-900/80 border border-amber-700/80 text-amber-200 font-serif text-sm flex items-center gap-2 hover:bg-amber-800 transition shadow-[0_0_15px_rgba(180,83,9,0.2)]"
            >
              <Save className="w-4 h-4" />
              {savedSuccess ? "Forged & Saved!" : "Inscribe in Armory"}
            </button>

            {onEnterArena && (
              <button
                onClick={() => onEnterArena({ name: weaponName, geometry, metallurgy, stats })}
                className="px-5 py-2 rounded bg-gradient-to-r from-red-950 to-stone-900 hover:from-red-900 hover:to-stone-800 border border-red-700/60 text-red-100 font-serif text-sm tracking-widest uppercase transition shadow-lg shadow-red-950/40"
              >
                Draw in Standoff
              </button>
            )}
          </div>
        </header>

        {/* Main Two-Column Workshop */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden pt-16">
          
          {/* Left Column: Interactive 3D Blade Viewport & Physics Dashboard */}
          <div className="lg:col-span-7 flex flex-col border-r border-stone-800/80 relative bg-[#090b0e]">
            {/* 3D Canvas */}
            <div
              className="relative flex-1 w-full h-[450px] lg:h-full cursor-grab active:cursor-grabbing"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              <canvas ref={canvasRef} className="w-full h-full block" />

              {/* Quick 3D Rotate Hint */}
              <div className="absolute bottom-4 left-4 text-[11px] font-mono text-stone-500 bg-black/60 px-2.5 py-1 rounded border border-stone-900 flex items-center gap-1.5 pointer-events-none">
                <RotateCw className="w-3 h-3 text-stone-400" />
                Click & Drag to rotate 3D blade
              </div>

              {/* Live Tameshigiri test result toast */}
              {tatamiCutTest && (
                <div className="absolute top-4 right-4 max-w-xs p-3 rounded bg-red-950/90 border border-red-800/80 text-xs font-serif text-red-200 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
                  <div className="font-mono text-[10px] text-red-400 uppercase tracking-widest mb-1 flex items-center gap-1">
                    <Crosshair className="w-3 h-3" /> Tameshigiri Cut Result
                  </div>
                  {tatamiCutTest}
                </div>
              )}
            </div>

            {/* Bottom Physics Readout Bar */}
            <div className="p-4 bg-stone-950/95 border-t border-stone-800/80 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-2.5 rounded bg-stone-900/60 border border-stone-800">
                <div className="text-stone-500 text-[10px] uppercase">Total Mass & Inertia</div>
                <div className="text-amber-400 font-bold text-sm mt-0.5">
                  {stats.weightKg} kg <span className="text-stone-400 font-normal">/ {stats.inertia} kg·m²</span>
                </div>
                <div className="text-[10px] text-stone-400 mt-0.5">Swing speed: {stats.swingSpeedMs}ms</div>
              </div>
              <div className="p-2.5 rounded bg-stone-900/60 border border-stone-800">
                <div className="text-stone-500 text-[10px] uppercase">Sweet Spot (Monouchi)</div>
                <div className="text-stone-200 font-bold text-sm mt-0.5">
                  {stats.sweetSpotStartCm} - {stats.sweetSpotEndCm} <span className="text-stone-500 text-[10px]">cm</span>
                </div>
                <div className="text-[10px] text-emerald-400 mt-0.5">Reach: {stats.tipReachCm} cm</div>
              </div>
              <div className="p-2.5 rounded bg-stone-900/60 border border-stone-800">
                <div className="text-stone-500 text-[10px] uppercase">Cutting Keenness</div>
                <div className="text-stone-200 font-bold text-sm mt-0.5">
                  {stats.cuttingEfficiency}% <span className="text-stone-500 text-[10px]">efficiency</span>
                </div>
                <div className="text-[10px] text-red-400 mt-0.5">Composure dmg: {stats.composureDamage}</div>
              </div>
              <div className="p-2.5 rounded bg-stone-900/60 border border-stone-800">
                <div className="text-stone-500 text-[10px] uppercase">Parry Window & Bind</div>
                <div className="text-stone-200 font-bold text-sm mt-0.5">
                  {stats.parryWindowMs} ms <span className="text-stone-500 text-[10px]">deflection</span>
                </div>
                <div className="text-[10px] text-cyan-400 mt-0.5">Clash stability: {stats.clashStability}%</div>
              </div>
            </div>
          </div>

          {/* Right Column: Customization Controls & Metallurgy Steps */}
          <div 
            className="lg:col-span-5 flex flex-col h-full bg-[#0b0d12] overflow-y-auto transition-all duration-700"
            style={{ boxShadow: `inset 0 0 150px ${getHeatColor(temperatureKelvin)}15` }}
          >
            {/* Wizard Progress Indicator */}
            <div className="p-4 bg-stone-950/70 border-b border-stone-800/80">
              <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 uppercase tracking-widest mb-2">
                <span>Forging Sequence</span>
                <span>Step {['alloy', 'heat', 'hammer', 'quench', 'fittings'].indexOf(activeTab) + 1} of 5</span>
              </div>
              <div className="flex gap-1 h-1.5 w-full bg-stone-900 rounded-full overflow-hidden">
                {['alloy', 'heat', 'hammer', 'quench', 'fittings'].map((tabId, idx) => {
                  const stepIdx = ['alloy', 'heat', 'hammer', 'quench', 'fittings'].indexOf(activeTab);
                  const isCompleted = idx < stepIdx;
                  const isActive = idx === stepIdx;
                  return (
                    <div 
                      key={tabId} 
                      className={`flex-1 transition-all duration-500 ${
                        isActive ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]' : 
                        isCompleted ? 'bg-amber-900/60' : 'bg-transparent'
                      }`} 
                    />
                  );
                })}
              </div>
              <div className="mt-3 flex items-center gap-2 text-amber-200 font-serif text-sm">
                {activeTab === 'alloy' && <><Layers className="w-4 h-4 text-amber-500" /> 1. Alloy Metallurgy</>}
                {activeTab === 'heat' && <><Flame className="w-4 h-4 text-amber-500" /> 2. Heat & Bellows</>}
                {activeTab === 'hammer' && <><Hammer className="w-4 h-4 text-amber-500" /> 3. Anvil Bevel</>}
                {activeTab === 'quench' && <><Sparkles className="w-4 h-4 text-amber-500" /> 4. Clay Hamon</>}
                {activeTab === 'fittings' && <><Shield className="w-4 h-4 text-amber-500" /> 5. Fittings & Review</>}
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col gap-6">
              {/* Weapon Title Input */}
              <div>
                <label className="text-[11px] uppercase font-mono tracking-wider text-stone-500 block mb-1">
                  Name of the Inscribed Steel
                </label>
                <input
                  type="text"
                  value={weaponName}
                  onChange={(e) => setWeaponName(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-stone-950 border border-stone-800 text-stone-200 font-serif text-sm focus:outline-none focus:border-amber-700/80"
                  placeholder="Give your blade a name..."
                />
              </div>

              {/* TAB 1: ALLOY METALLURGY */}
              {activeTab === "alloy" && (
                <div className="flex flex-col gap-5">
                  <div className="space-y-2">
                    {Object.values(FORGE_MATERIALS).map((mat) => {
                      const currentEntry = blendEntries.find((e) => e.materialId === mat.id);
                      const currentRatio = currentEntry ? Math.round(currentEntry.ratio * 100) : 0;

                      return (
                        <div
                          key={mat.id}
                          className={`flex items-center gap-4 py-2 px-3 rounded border transition ${
                            currentRatio > 0
                              ? "bg-stone-900/90 border-amber-900/70"
                              : "bg-stone-950/60 border-stone-900 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <div className="w-24 flex-shrink-0 flex flex-col">
                            <span className="text-amber-500 font-serif text-sm">{mat.kanji}</span>
                            <span className="text-stone-300 font-serif text-[11px] truncate leading-tight">{mat.name}</span>
                          </div>
                          
                          <div className="flex-1 flex flex-col gap-1 justify-center">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={currentRatio}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) / 100;
                                setBlendEntries((prev) => {
                                  const filtered = prev.filter((item) => item.materialId !== mat.id);
                                  if (val > 0) filtered.push({ materialId: mat.id, ratio: val });
                                  return filtered.length > 0 ? filtered : [{ materialId: "tamahagane", ratio: 1.0 }];
                                });
                              }}
                              className="w-full accent-amber-500 h-1.5 bg-stone-800 rounded-full cursor-pointer hover:accent-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500/50 shadow-inner"
                            />
                            <div className="flex justify-between text-[9px] font-mono text-stone-500">
                              <span>{mat.hardnessHRC} HRC | {mat.carbonContent}% C</span>
                              <span className="text-amber-400 font-bold">{currentRatio}%</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Folding Count */}
                  <div className="p-3.5 rounded bg-stone-950 border border-stone-800">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-mono text-stone-300">Damascus Folds</span>
                      <span className="text-xs font-mono font-bold text-amber-400">
                        {foldCount} Folds ({metallurgy.effectiveLayers.toLocaleString()} L)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      value={foldCount}
                      onChange={(e) => setFoldCount(parseInt(e.target.value, 10))}
                      className="w-full accent-amber-500 h-1.5 bg-stone-800 rounded-full cursor-pointer hover:accent-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500/50 shadow-inner mt-1"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: HEAT & BELLOWS */}
              {activeTab === "heat" && (
                <div className="flex flex-col gap-5 items-center justify-center h-full">
                  <div
                    className="w-24 h-24 rounded-full border-4 border-stone-800 flex items-center justify-center transition-all duration-300 shadow-2xl"
                    style={{
                      backgroundColor: getHeatColor(temperatureKelvin),
                      boxShadow: `0 0 35px ${getHeatColor(temperatureKelvin)}60`,
                    }}
                  >
                    <Flame className="w-10 h-10 text-stone-950" />
                  </div>

                  <div className="text-center font-mono">
                    <div className="text-lg font-bold text-stone-100">{temperatureKelvin} K</div>
                    <div className="text-xs text-stone-400">
                      {temperatureKelvin > 1200
                        ? "Optimal Malleable State"
                        : temperatureKelvin > 900
                        ? "Warm - Requires Bellows"
                        : "Too Cold for Shaping"}
                    </div>
                  </div>

                  <button
                    onClick={handlePumpBellows}
                    className="px-6 py-2.5 rounded bg-amber-950/80 hover:bg-amber-900 border border-amber-700/80 text-amber-200 font-serif text-xs uppercase tracking-widest flex items-center gap-2 transition active:scale-95"
                  >
                    <Flame className="w-4 h-4 text-amber-400 animate-pulse" />
                    Pump Tatara Bellows
                  </button>
                  <div className="text-[10px] font-mono text-stone-500">Pumps: {bellowsPumps}</div>
                </div>
              )}

              {/* TAB 3: ANVIL BEVEL & CURVATURE */}
              {activeTab === "hammer" && (
                <div className="flex flex-col gap-5">
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => handleHammerStrike("bevel")} className="p-3 rounded bg-stone-950 hover:bg-stone-900 border border-stone-800 hover:border-amber-700 text-left transition flex flex-col gap-1 active:scale-95">
                      <div className="font-serif text-xs text-amber-300 font-semibold flex items-center gap-1.5"><Hammer className="w-3.5 h-3.5" /> Thin Ha (Bevel)</div>
                    </button>
                    <button onClick={() => handleHammerStrike("spine")} className="p-3 rounded bg-stone-950 hover:bg-stone-900 border border-stone-800 hover:border-amber-700 text-left transition flex flex-col gap-1 active:scale-95">
                      <div className="font-serif text-xs text-amber-300 font-semibold flex items-center gap-1.5"><Hammer className="w-3.5 h-3.5" /> Reinforce Mune</div>
                    </button>
                    <button onClick={() => handleHammerStrike("sori")} className="p-3 rounded bg-stone-950 hover:bg-stone-900 border border-stone-800 hover:border-amber-700 text-left transition flex flex-col gap-1 active:scale-95">
                      <div className="font-serif text-xs text-amber-300 font-semibold flex items-center gap-1.5"><Hammer className="w-3.5 h-3.5" /> Induce Sori (Curve)</div>
                    </button>
                    <button onClick={() => handleHammerStrike("tip")} className="p-3 rounded bg-stone-950 hover:bg-stone-900 border border-stone-800 hover:border-amber-700 text-left transition flex flex-col gap-1 active:scale-95">
                      <div className="font-serif text-xs text-amber-300 font-semibold flex items-center gap-1.5"><Hammer className="w-3.5 h-3.5" /> Draw Kissaki (Tip)</div>
                    </button>
                  </div>

                  <div className="p-3.5 rounded bg-stone-950 border border-stone-800 space-y-4 font-mono text-xs">
                    <div>
                      <div className="flex justify-between text-stone-400 mb-1"><span>Nagasa (Length)</span><span className="text-amber-400">{geometry.bladeLength} cm</span></div>
                      <input type="range" min={35} max={140} step={0.5} value={geometry.bladeLength} onChange={(e) => setGeometry((prev) => ({ ...prev, bladeLength: parseFloat(e.target.value) }))} className="w-full accent-amber-500 h-1.5 bg-stone-800 rounded-full cursor-pointer hover:accent-amber-400" />
                    </div>
                    <div>
                      <div className="flex justify-between text-stone-400 mb-1"><span>Sori (Curvature)</span><span className="text-amber-400">{geometry.curvature} cm</span></div>
                      <input type="range" min={0.0} max={4.5} step={0.1} value={geometry.curvature} onChange={(e) => setGeometry((prev) => ({ ...prev, curvature: parseFloat(e.target.value) }))} className="w-full accent-amber-500 h-1.5 bg-stone-800 rounded-full cursor-pointer hover:accent-amber-400" />
                    </div>
                    <div>
                      <div className="flex justify-between text-stone-400 mb-1"><span>Point of Balance</span><span className="text-amber-400">{geometry.balanceShift > 0 ? "Tip-Heavy" : geometry.balanceShift < 0 ? "Hand-Agile" : "Neutral"}</span></div>
                      <input type="range" min={-1.0} max={1.0} step={0.05} value={geometry.balanceShift} onChange={(e) => setGeometry((prev) => ({ ...prev, balanceShift: parseFloat(e.target.value) }))} className="w-full accent-amber-500 h-1.5 bg-stone-800 rounded-full cursor-pointer hover:accent-amber-400" />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: CLAY HAMON & QUENCHING */}
              {activeTab === "quench" && (
                <div className="flex flex-col gap-5">
                  <div className="space-y-2">
                    {[
                      { id: "gunome", name: "Gunome (Undulating Hills)", desc: "Consistent rounded peaks." },
                      { id: "suguha", name: "Suguha (Straight Line)", desc: "Ancient orthodox style for clean center cuts." },
                      { id: "notare", name: "Notare (Gentle River Wave)", desc: "Organic flowing temper line." },
                      { id: "midare", name: "Midare (Wild Disorder)", desc: "Chaotic crystalline spikes." },
                      { id: "choji", name: "Choji (Clove Blossoms)", desc: "Complex floral crystallization." },
                    ].map((pat) => (
                      <button
                        key={pat.id}
                        onClick={() => setGeometry((prev) => ({ ...prev, hamonPattern: pat.id as BladeGeometry["hamonPattern"] }))}
                        className={`w-full p-2.5 rounded border text-left transition font-mono ${
                          geometry.hamonPattern === pat.id
                            ? "bg-amber-950/50 border-amber-700/80 text-amber-200"
                            : "bg-stone-950/60 border-stone-800 text-stone-400 hover:text-stone-200"
                        }`}
                      >
                        <div className="font-serif text-xs font-semibold">{pat.name}</div>
                        <div className="text-[10px] text-stone-500">{pat.desc}</div>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4">
                    <button
                      onClick={handleQuench}
                      disabled={isQuenchingAnim}
                      className="w-full py-3 rounded bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-700/60 text-cyan-200 font-serif text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition active:scale-95 shadow-[0_0_15px_rgba(8,145,178,0.2)]"
                    >
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      {isQuenchingAnim ? "Quenching..." : "Plunge into Water Trough"}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 5: FITTINGS & TAMESHIGIRI TEST */}
              {activeTab === "fittings" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <label className="text-[11px] font-mono text-stone-500 uppercase block mb-1.5">Tsuba (Handguard)</label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "iron_mokko", name: "Iron Mokko" },
                        { id: "sukashi_crane", name: "Sukashi Crane" },
                        { id: "octagonal", name: "Octagonal" },
                        { id: "minimal_plain", name: "Minimal Maru" },
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => setGeometry((prev) => ({ ...prev, tsubaStyle: t.id as BladeGeometry["tsubaStyle"] }))}
                          className={`p-2 rounded border text-xs font-mono transition ${
                            geometry.tsubaStyle === t.id ? "bg-amber-950/60 border-amber-700 text-amber-200" : "bg-stone-950 border-stone-800 text-stone-400"
                          }`}
                        >{t.name}</button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-stone-500 uppercase block mb-1.5">Tsuka Ito (Handle Cord)</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "charcoal", name: "Charcoal", color: "#1c1917" },
                        { id: "crimson", name: "Crimson", color: "#7f1d1d" },
                        { id: "indigo", name: "Indigo", color: "#1e1b4b" },
                        { id: "leather", name: "Leather", color: "#451a03" },
                        { id: "unbleached", name: "Hemp", color: "#d6d3d1" },
                      ].map((c) => (
                        <button
                          key={c.id}
                          onClick={() => setGeometry((prev) => ({ ...prev, tsukaWrapColor: c.id }))}
                          className={`p-2 rounded border text-xs font-mono flex items-center gap-2 transition ${
                            geometry.tsukaWrapColor === c.id ? "bg-stone-900 border-amber-700 text-stone-200" : "bg-stone-950 border-stone-800 text-stone-400"
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full border border-stone-600" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 mt-auto">
                    <button
                      onClick={handleTameshigiriTest}
                      className="w-full py-3 rounded-lg bg-stone-950 hover:bg-stone-900 border border-stone-800 hover:border-red-900 text-stone-200 font-serif text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]"
                    >
                      <Crosshair className="w-4 h-4 text-red-500" />
                      Test-Cut Tatami Mat (Tameshigiri)
                    </button>
                  </div>
                </div>
              )}

              {/* Wizard Navigation Controls */}
              <div className="mt-auto pt-6 border-t border-stone-800/80 flex items-center justify-between">
                <button
                  onClick={() => {
                    const steps: ("alloy" | "heat" | "hammer" | "quench" | "fittings")[] = ['alloy', 'heat', 'hammer', 'quench', 'fittings'];
                    const idx = steps.indexOf(activeTab);
                    if (idx > 0) setActiveTab(steps[idx - 1]);
                  }}
                  disabled={activeTab === 'alloy'}
                  className={`px-4 py-2 rounded text-xs font-mono uppercase tracking-wider transition ${
                    activeTab === 'alloy' ? 'text-stone-700 cursor-not-allowed' : 'text-stone-400 hover:text-stone-200 hover:bg-stone-900 border border-stone-800'
                  }`}
                >
                  Previous
                </button>
                
                <button
                  onClick={() => {
                    const steps: ("alloy" | "heat" | "hammer" | "quench" | "fittings")[] = ['alloy', 'heat', 'hammer', 'quench', 'fittings'];
                    const idx = steps.indexOf(activeTab);
                    if (idx < steps.length - 1) setActiveTab(steps[idx + 1]);
                  }}
                  disabled={activeTab === 'fittings'}
                  className={`px-6 py-2 rounded font-serif text-sm transition ${
                    activeTab === 'fittings' ? 'opacity-0 pointer-events-none' : 'bg-amber-900/80 hover:bg-amber-800 text-amber-100 border border-amber-700/80 shadow-[0_0_15px_rgba(180,83,9,0.3)]'
                  }`}
                >
                  Proceed to Next Step
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}