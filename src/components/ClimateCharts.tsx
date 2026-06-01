import React from 'react';
import { Shield, Thermometer, Wind, AlertTriangle, Cloud, Layers, Flame, Droplets } from 'lucide-react';
import { parseScientificResponse, renderMath } from '../utils';

interface ClimateChartsProps {
  temperature: number;
  tempUnit: 'C' | 'K';
  pressure: number;
  pressUnit: 'hPa' | 'Pa';
  humidity: number;
  geomagneticField: number;
  riskIndex: number;
  classification: string;
  explanationLevel?: 'basic' | 'technical' | 'university' | 'advanced_eng';
}

export default function ClimateCharts({
  temperature,
  tempUnit,
  pressure,
  pressUnit,
  humidity,
  geomagneticField,
  riskIndex,
  classification,
  explanationLevel,
}: ClimateChartsProps) {
  // Sound exploration probe altitude state (0 to 5000 meters)
  const [probeZ, setProbeZ] = React.useState<number>(1000);
  const [shieldActive, setShieldActive] = React.useState<boolean>(true);

  // Surface conversions
  const tCel = tempUnit === 'C' ? temperature : temperature - 273.15;
  const tKel = tCel + 273.15;
  const pPa = pressUnit === 'Pa' ? pressure : pressure * 100;
  const hRel = humidity;

  // Magnus-Tetens Equation for Surface Dew Point (Ponto de Orvalho ao Solo)
  const aVal = 17.27;
  const bVal = 237.7;
  const alphaS = ((aVal * tCel) / (bVal + tCel)) + Math.log(Math.max(1, hRel) / 100);
  const tDewSolo = (bVal * alphaS) / (aVal - alphaS);

  // Height of Lifting Condensation Level (LCL - Nível de Condensação) in meters
  // Atmospheric approximation: z_LCL ≈ 125 * (T_solo - T_dew_solo)
  const zLCL = Math.max(0, Math.round(125 * (tCel - tDewSolo)));

  // Stability Classification
  // Thermal Inversion (Inversão Térmica): High pressure & cold ground under stable atmosphere
  const hasInversion = pPa > 101300 && tCel < 24;
  
  // Custom lapse rate (Gamma) based on relative humidity
  // Wet adiabatic lapse rate (~5.5 C/km) vs Dry (~8-10 C/km)
  const normalLapseRate = 0.008 - 0.0025 * (hRel / 100); // °C/m

  // Compute physical variables at Probe Height z
  let probeT = tCel;
  let layerEquation = "";
  let currentLayerLabel = "";
  let currentLayerDesc = "";

  if (hasInversion) {
    if (probeZ <= 400) {
      // Temperature increases in the first 400m inversion boundary
      const rate = 8 / 400; // +8°C over 400m
      probeT = tCel + rate * probeZ;
      layerEquation = "$\\theta(z) = \\theta_0 + \\alpha \\cdot z$";
      currentLayerLabel = "Camada de Inversão Térmica";
      currentLayerDesc = "Ar quente sobre ar frio. Estabilidade absoluta que retém os poluentes ao nível do solo.";
    } else {
      const tInversaoTop = tCel + 8;
      probeT = tInversaoTop - normalLapseRate * (probeZ - 400);
      layerEquation = "$\\theta(z) = \\theta_{\\text{inv}} - \\Gamma \\cdot (z-400)$";
      currentLayerLabel = "Troposfera Acima da Inversão";
      currentLayerDesc = "Transição livre das correntes, dissipação de calor normal após a franja estável.";
    }
  } else {
    probeT = tCel - normalLapseRate * probeZ;
    layerEquation = "$\\theta(z) = \\theta_0 - \\Gamma \\cdot z$";
    
    if (probeZ < 500) {
      currentLayerLabel = "Camada Limite Planetária (CLP)";
      currentLayerDesc = "Contato direto com a superfície territorial de Paragominas. Alta turbulência e trocas intensas de umidade.";
    } else if (Math.abs(probeZ - zLCL) < 200) {
      currentLayerLabel = "Zona de Condensação Hidrogênica";
      currentLayerDesc = "A altitude atinge o Ponto de Orvalho local. Formação ativa de convecção e nuvens.";
    } else {
      currentLayerLabel = "Troposfera Equatorial Livre";
      currentLayerDesc = "Dispersão livre de plumas industriais orientada por ventos geostróficos altos.";
    }
  }

  // Dew point at probe height z (drops by approx 0.0018 °C per meter dry lapse)
  let probeTD = tDewSolo - 0.0018 * probeZ;
  
  // Under thermodynamic constraint, actual temperature cannot drop below dew point
  if (probeT < probeTD) {
    probeT = probeTD;
  }

  // Barometric pressure calculation (ISA scale level approximation: H = 8000m)
  const probeP_Pa = pPa * Math.exp(-probeZ / 8000);
  const probeP_hPa = probeP_Pa / 100;

  // Air Density using ideal gas equation: rho(z) = P(z) / (R * T(z))
  const airR = 287.05;
  const probeT_K = probeT + 273.15;
  const probeRho = probeP_Pa / (airR * probeT_K);

  // Saturated status
  const isSaturated = Math.abs(probeT - probeTD) < 0.5 || probeZ >= zLCL;

  // Auxiliary function to get variables at any height
  const getAtmValuesAtZ = (targetZ: number) => {
    let zT = tCel;
    if (hasInversion) {
      if (targetZ <= 400) {
        const rate = 8 / 400; // +8°C over 400m
        zT = tCel + rate * targetZ;
      } else {
        const tInversaoTop = tCel + 8;
        zT = tInversaoTop - normalLapseRate * (targetZ - 400);
      }
    } else {
      zT = tCel - normalLapseRate * targetZ;
    }
    
    let zTD = tDewSolo - 0.0018 * targetZ;
    if (zT < zTD) {
      zT = zTD;
    }
    return { temp: zT, dewPoint: zTD };
  };

  // Magnetosphere variables
  const magFactor = Math.min(Math.max((geomagneticField - 20) / 45, 0.1), 3);
  const isHighMagnetism = geomagneticField > 65;
  const isAmasPresent = geomagneticField < 24;
  const bsX = Math.round(220 - 32 * magFactor);
  const magLabelX = Math.round((bsX + 220) / 2);
  const smokeDuration = isHighMagnetism ? "1.6s" : "3.0s";

  return (
    <div id="visualizer-container" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      
      {/* 1. MAGNETOSPHERE CARD */}
      <div id="magnetosphere-visual" className="border border-slate-800 bg-slate-950/85 rounded-xl p-4 flex flex-col justify-between min-h-[430px] h-auto shadow-lg">
        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap sm:flex-nowrap">
          <span className="text-xs font-mono text-slate-300 uppercase tracking-widest flex items-center gap-1.5 flex-nowrap">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-sans font-bold text-slate-100 flex items-center gap-1 whitespace-nowrap">
              BLINDAGEM MAGNETOSFÉRICA
              {explanationLevel !== 'basic' && (
                <span className="title-math-reduced text-slate-400">
                  ({renderMath("B_{\\oplus}")})
                </span>
              )}
            </span>
          </span>

          <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
            <span className="text-[9px] font-mono text-slate-400 font-bold">ESCUDO:</span>
            <button
              type="button"
              onClick={() => setShieldActive(!shieldActive)}
              className={`relative inline-flex h-4 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                shieldActive ? 'bg-emerald-500' : 'bg-red-600 animate-pulse'
              }`}
              title="Alternar Blindagem Magnetosférica"
            >
              <span
                className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  shieldActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <span className={`text-[9px] font-bold font-mono w-6 text-center ${shieldActive ? 'text-emerald-400' : 'text-red-500 animate-pulse'}`}>
              {shieldActive ? 'ON' : 'OFF'}
            </span>
          </div>

          <span className="text-xs font-mono text-emerald-400 font-bold bg-slate-900 px-2.5 py-1 rounded border border-emerald-900/40">
            {geomagneticField.toFixed(1)} μT
          </span>
        </div>

        {/* Live SVG drawing of the magnetic shield */}
        <div className="relative flex-1 flex items-center justify-center bg-slate-900/30 rounded-lg overflow-hidden border border-slate-900/60 my-2 min-h-[160px]">
          {/* Core equation in LaTeX bottom left - Styled for pure white, maximum contrast & no transparency */}
          {explanationLevel !== 'basic' && (
            <div className="absolute top-2 left-2 pointer-events-none bg-[#020617] border border-slate-700 px-2 py-1 rounded text-[10px] text-white font-mono flex items-center gap-1.5 shadow-md">
              <span className="text-[#e2e8f0] font-sans font-bold">Força:</span>
              <span className="lorentz-equation-math-white inline-flex items-center">
                {renderMath("\\vec{F}_L = q(\\vec{v} \\times \\vec{B})")}
              </span>
            </div>
          )}

          <svg className="w-full h-full" viewBox="0 0 300 160">
            <defs>
              {/* Animations and styles inside SVG */}
              <style>{`
                @keyframes heatingOrange {
                  0% { opacity: 0; }
                  50% { opacity: 0.6; }
                  100% { opacity: 0.95; }
                }
                @keyframes heatingRed {
                  0% { opacity: 0; }
                  30% { opacity: 0; }
                  100% { opacity: 1; }
                }
                @keyframes heatExpansion1 {
                  0% { r: 12; opacity: 0.9; stroke: #f97316; }
                  50% { r: 19; opacity: 0.5; stroke: #ef4444; }
                  100% { r: 27; opacity: 0; stroke: #b91c1c; }
                }
                @keyframes heatExpansion2 {
                  0% { r: 12; opacity: 0; stroke: #f97316; }
                  25% { r: 12; opacity: 0.9; stroke: #f97316; }
                  75% { r: 21; opacity: 0.5; stroke: #ef4444; }
                  100% { r: 28; opacity: 0; stroke: #dc2626; }
                }
                @keyframes risingSmokePart1 {
                  0% { transform: translateY(0) scale(0.3); opacity: 0; }
                  10% { opacity: 0.7; }
                  100% { transform: translateY(-16px) scale(1.2); opacity: 0; }
                }
                @keyframes risingSmokePart2 {
                  0% { transform: translateY(0) scale(0.3); opacity: 0; }
                  10% { opacity: 0.6; }
                  100% { transform: translateY(-22px) scale(1.4); opacity: 0; }
                }
                @keyframes risingSmokePart3 {
                  0% { transform: translateY(0) scale(0.2); opacity: 0; }
                  10% { opacity: 0.5; }
                  100% { transform: translateY(-28px) scale(1.6); opacity: 0; }
                }
                @keyframes swiftSolarBlast {
                  0% { stroke-dashoffset: 200; }
                  100% { stroke-dashoffset: 0; }
                }
                .solar-blast {
                  stroke-dasharray: 8 6;
                  animation: swiftSolarBlast 1.5s linear infinite;
                }
              `}</style>

              {/* Markers for directed arrows */}
              <marker id="wind-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f39c12" />
              </marker>
              <marker id="deflect-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#e67e22" />
              </marker>
              <radialGradient id="sun-glow" cx="0%" cy="50%" r="100%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="1" />
                <stop offset="30%" stopColor="#facc15" stopOpacity="0.8" />
                <stop offset="65%" stopColor="#f97316" stopOpacity="0.3" />
                <stop offset="100%" stopColor="transparent" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="earth-glow">
                <stop offset="0%" stopColor="#60a5fa" />
                <stop offset="60%" stopColor="#1d4ed8" />
                <stop offset="100%" stopColor="#0f172a" />
              </radialGradient>
              <radialGradient id="earth-hot-orange">
                <stop offset="0%" stopColor="#ffedd5" />
                <stop offset="35%" stopColor="#ea580c" stopOpacity="0.95" />
                <stop offset="75%" stopColor="#9a3412" />
                <stop offset="100%" stopColor="#431407" />
              </radialGradient>
              <radialGradient id="earth-hot-red">
                <stop offset="0%" stopColor="#fee2e2" />
                <stop offset="30%" stopColor="#ef4444" stopOpacity="0.98" />
                <stop offset="70%" stopColor="#991b1b" />
                <stop offset="100%" stopColor="#450a0a" />
              </radialGradient>
            </defs>

            {/* Sun at the far left */}
            <circle cx="-10" cy="80" r="45" fill="url(#sun-glow)" />
            <circle cx="-10" cy="80" r="25" fill="#eab308" stroke="#d97706" strokeWidth="1.5" className="animate-pulse" />
            <text x="4" y="83" fill="#ffffff" fontSize="8" fontWeight="extrabold" fontFamily="sans-serif">SOL</text>
            
            {/* Vento Solar (Solar wind flow arrows & deflected particles) */}
            {shieldActive ? (
              <g>
                <text x="42" y="22" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">VENTO SOLAR (H⁺, He²⁺)</text>
                
                {/* Directed solar wind streams bending at bsX */}
                {/* Top Stream */}
                <path d={`M 20 35 L ${bsX - 45} 35 Q ${bsX} 35 ${bsX + 40} 12`} fill="none" stroke="#f39c12" strokeWidth="1.5" markerEnd="url(#wind-arrow)" />
                {/* Mid-Top Stream */}
                <path d={`M 20 58 L ${bsX - 30} 58 Q ${bsX} 58 ${bsX + 50} 32`} fill="none" stroke="#f39c12" strokeWidth="1.5" markerEnd="url(#wind-arrow)" />
                
                {/* Center streams showing force deflection */}
                <path d={`M 20 77 L ${bsX - 25} 77 Q ${bsX - 5} 77 ${bsX + 30} 50`} fill="none" stroke="#e67e22" strokeWidth="1.8" markerEnd="url(#deflect-arrow)" />
                <path d={`M 20 83 L ${bsX - 25} 83 Q ${bsX - 5} 83 ${bsX + 30} 110`} fill="none" stroke="#e67e22" strokeWidth="1.8" markerEnd="url(#deflect-arrow)" />
                
                {/* Mid-Bottom Stream */}
                <path d={`M 20 102 L ${bsX - 30} 102 Q ${bsX} 102 ${bsX + 50} 128`} fill="none" stroke="#f39c12" strokeWidth="1.5" markerEnd="url(#wind-arrow)" />
                {/* Bottom Stream */}
                <path d={`M 20 125 L ${bsX - 45} 125 Q ${bsX} 125 ${bsX + 40} 148`} fill="none" stroke="#f39c12" strokeWidth="1.5" markerEnd="url(#wind-arrow)" />

                {/* Labels for Desvio/Lorentz deflection */}
                <text x={Math.max(bsX - 55, 60)} y="152" fill="#e67e22" fontSize="6.5" fontFamily="monospace" fontWeight="bold">DESVIO DE PARTÍCULAS</text>
              </g>
            ) : (
              <g>
                <text x="42" y="22" fill="#f87171" fontSize="7" fontFamily="monospace" fontWeight="extrabold">VENTO SOLAR DIRETO (INTERSEÇÃO TOTAL)</text>
                
                {/* Straight streams bombarding Earth directly (Earth cx is 220, ending at impact zone) */}
                <path d="M 20 35 L 210 35" fill="none" stroke="#f97316" strokeWidth="1.5" markerEnd="url(#wind-arrow)" className="solar-blast" />
                <path d="M 20 58 L 210 58" fill="none" stroke="#ef4444" strokeWidth="1.5" markerEnd="url(#wind-arrow)" className="solar-blast" style={{ animationDelay: '0.3s' }} />
                <path d="M 20 80 L 210 80" fill="none" stroke="#dc2626" strokeWidth="2.0" markerEnd="url(#wind-arrow)" className="solar-blast" style={{ animationDelay: '0.6s' }} />
                <path d="M 20 102 L 210 102" fill="none" stroke="#ef4444" strokeWidth="1.5" markerEnd="url(#wind-arrow)" className="solar-blast" style={{ animationDelay: '0.9s' }} />
                <path d="M 20 125 L 210 125" fill="none" stroke="#f97316" strokeWidth="1.5" markerEnd="url(#wind-arrow)" className="solar-blast" style={{ animationDelay: '1.2s' }} />

                {/* Sparkling energetic particles colliding with atmosphere */}
                <circle cx="204" cy="72" r="1.5" fill="#facc15" className="animate-ping" />
                <circle cx="206" cy="80" r="2.2" fill="#ef4444" className="animate-ping" style={{ animationDelay: '0.4s' }} />
                <circle cx="203" cy="88" r="1.5" fill="#f97316" className="animate-ping" style={{ animationDelay: '0.8s' }} />
                <circle cx="207" cy="65" r="1.2" fill="#facc15" className="animate-ping" style={{ animationDelay: '1.2s' }} />
                <circle cx="205" cy="94" r="1.8" fill="#f43f5e" className="animate-ping" style={{ animationDelay: '1.6s' }} />

                <text x="110" y="152" fill="#f87171" fontSize="6.5" fontFamily="monospace" fontWeight="bold" className="animate-pulse">ERUPÇÃO E RADIAÇÃO DIRETAS NA ATMOSFERA</text>
              </g>
            )}

            {/* Earth (cx=220, cy=80) */}
            <g>
              {/* Atmosphere outer reddish heat glow when shield is OFF */}
              {!shieldActive && (
                <>
                  <circle 
                    cx="220" 
                    cy="80" 
                    r="15" 
                    fill="none" 
                    stroke="#dc2626" 
                    strokeWidth="3.2" 
                    strokeOpacity="0.85" 
                    className="animate-pulse" 
                  />
                  <circle 
                    cx="220" 
                    cy="80" 
                    r="19" 
                    fill="none" 
                    stroke="#ef4444" 
                    strokeWidth="1.5" 
                    strokeOpacity="0.45" 
                    className="animate-ping" 
                  />
                  {/* Heat wave rings expanding and fading */}
                  <circle 
                    cx="220" 
                    cy="80" 
                    r="12" 
                    fill="none" 
                    strokeWidth="1.2" 
                    strokeDasharray="2,2"
                    style={{ animation: 'heatExpansion1 3.5s infinite linear' }} 
                  />
                  <circle 
                    cx="220" 
                    cy="80" 
                    r="12" 
                    fill="none" 
                    strokeWidth="0.8" 
                    style={{ animation: 'heatExpansion2 3.5s infinite linear' }} 
                  />
                </>
              )}

              {/* Atmosphere outer blue glow under standard state */}
              {shieldActive && (
                <circle 
                  cx="220" 
                  cy="80" 
                  r="16" 
                  fill="none" 
                  stroke="#60a5fa" 
                  strokeWidth="1.5" 
                  strokeOpacity="0.45" 
                />
              )}

              {/* Base Earth circle */}
              <circle 
                cx="220" 
                cy="80" 
                r="11" 
                fill="url(#earth-glow)" 
                stroke={shieldActive ? "#0284c7" : "#7f1d1d"} 
                strokeWidth="1.2" 
              />

              {/* Gradual orange superheat overlay */}
              {!shieldActive && (
                <circle 
                  cx="220" 
                  cy="80" 
                  r="11" 
                  fill="url(#earth-hot-orange)" 
                  style={{ animation: 'heatingOrange 6s forwards ease-in-out' }}
                />
              )}

              {/* Gradual red intense heat overlay */}
              {!shieldActive && (
                <circle 
                  cx="220" 
                  cy="80" 
                  r="11" 
                  fill="url(#earth-hot-red)" 
                  style={{ animation: 'heatingRed 12s forwards ease-in-out' }}
                />
              )}

              {/* Landmass indicators updated for heat state */}
              <path 
                d="M 215 75 Q 217 73 218 76 Q 216 80 220 80 Q 222 75 224 77" 
                fill="none" 
                stroke={shieldActive ? "#10b981" : "#fee2e2"} 
                strokeWidth="1.2" 
                strokeLinecap="round" 
                opacity="0.65" 
              />

              {/* Continuous Smoke Particle animation rising directly from Earth's surface when OFF */}
              {!shieldActive && (
                <g transform="translate(220, 80)">
                  <circle cx="-3" cy="-1" r="2.2" fill="#52525b" style={{ animation: `risingSmokePart1 ${smokeDuration} infinite ease-out` }} />
                  <circle cx="3" cy="-3" r="2.8" fill="#3f3f46" style={{ animation: `risingSmokePart2 ${smokeDuration} infinite ease-out`, animationDelay: '1s' }} />
                  <circle cx="-1" cy="-2" r="3.2" fill="#27272a" style={{ animation: `risingSmokePart3 ${smokeDuration} infinite ease-out`, animationDelay: '2s' }} />
                </g>
              )}
              
              {/* Pointer indicator for Earth */}
              <path d="M 220 92 L 220 113 L 206 113" fill="none" stroke="#64748b" strokeWidth="0.5" />
              <text x="201" y="115" fill="#e2e8f0" fontSize="7" fontFamily="sans-serif" fontWeight="extrabold" textAnchor="end">TERRA</text>
            </g>

            {/* Bow Shock boundary wave (Choque em Arco) dynamically shifted - only if Shield is Active! */}
            {shieldActive && (
              <g>
                <path
                  d={`M ${bsX} 15 Q ${bsX + (220 - bsX) * 0.45} 80 ${bsX} 145`}
                  fill="none"
                  stroke={isAmasPresent ? "#ff4757" : "#38bdf8"}
                  strokeWidth="2.2"
                  strokeDasharray="3,2"
                />
                <text x={bsX + 4} y="22" fill="#38bdf8" fontSize="7" fontFamily="monospace" fontWeight="extrabold" textAnchor="start">
                  CHOQUE EM ARCO
                </text>
              </g>
            )}

            {/* Magnetosphere lines (Linhas de Campo) – only if Shield is Active! */}
            {shieldActive && (
              <g>
                {/* Inner loop */}
                <path
                  d={`M 220 69 C ${bsX + 4} 52, ${bsX + 4} 108, 220 91 C 255 108, 275 93, 220 69`}
                  fill="none"
                  stroke={isAmasPresent ? "#fda4af" : "#10b981"}
                  strokeWidth="1.5"
                  strokeOpacity="0.8"
                />
                {/* Outer loop */}
                <path
                  d={`M 220 69 C ${bsX - 12} 32, ${bsX - 12} 128, 220 91 C 275 138, 290 80, 220 69`}
                  fill="none"
                  stroke={isAmasPresent ? "#fecdd3" : "#059669"}
                  strokeWidth="1.2"
                  strokeDasharray="4,2"
                  strokeOpacity="0.6"
                />
                {/* Field Label Pointer */}
                <path d={`M ${magLabelX} 43 L 180 26 L 155 26`} fill="none" stroke="#cbd5e1" strokeWidth="0.5" />
                <text x="150" y="28.5" fill="#10b981" fontSize="7.5" fontFamily="sans-serif" fontWeight="bold" textAnchor="end">MAGNETOSFERA</text>
              </g>
            )}
          </svg>

          {/* Status Overlay */}
          <div className="absolute bottom-1.5 right-2 text-[10px] font-mono select-none">
            {!shieldActive ? (
              <span className="text-red-400 font-bold bg-red-950/90 px-3 py-1 border border-red-500 rounded flex items-center gap-1.5 animate-pulse shadow-lg text-[9.5px]">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                <span>⚠️ EXPOSIÇÃO SOLAR CRÍTICA | 🔥 BLINDAGEM MAGNÉTICA INATIVA</span>
              </span>
            ) : isHighMagnetism ? (
              <span className="text-red-400 font-bold bg-red-950/50 px-2 py-0.5 rounded border border-red-900/50 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 animate-bounce" /> FLUXO SOLAR EXTREMO (SURA)
              </span>
            ) : isAmasPresent ? (
              <span className="text-pink-400 font-bold bg-pink-950/60 px-2 py-0.5 rounded border border-pink-900/50 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> FENÔMENO AMAS ATIVO (REBAIXADO)
              </span>
            ) : (
              <span className="text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/40">
                BLINDAGEM EQUATORIAL SEGURA
              </span>
            )}
          </div>
        </div>

        {/* Dynamic Magnetosphere insights, Reports and Alertas */}
        {shieldActive ? (
          <div className="grid grid-cols-2 gap-2 text-[10px] bg-slate-900/30 p-2.5 rounded-lg border border-slate-900">
            <div className="flex flex-col gap-1 text-emerald-400 font-sans font-bold text-[9.5px]">
              <span className="flex items-center gap-1">
                ✓ Magnetosfera ativa
              </span>
              <span className="flex items-center gap-1">
                ✓ Desvio das partículas solares
              </span>
            </div>
            <div className="flex flex-col gap-1 text-emerald-400 font-sans font-bold text-[9.5px]">
              <span className="flex items-center gap-1">
                ✓ Terra protegida
              </span>
              <span className="flex items-center gap-1">
                ✓ Blindagem planetária operacional
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 bg-red-950/20 p-3 rounded-lg border border-red-900/40 text-slate-200">
            {/* Mensagem Dramática: ALERTA PLANETÁRIO */}
            <div className="bg-red-900/40 p-2.5 rounded border border-red-800/60">
              <div className="flex items-center gap-1.5 text-xs text-red-400 font-extrabold uppercase tracking-wide">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                ⚠️ ALERTA PLANETÁRIO CRÍTICO
              </div>
              <p className="text-[10px] text-slate-200 font-sans mt-1 leading-normal font-medium">
                A Terra perdeu completamente sua principal defesa contra o vento solar. As partículas energéticas de alta radiação colidem diretamente com o sistema atmosférico.
              </p>
              <div className="grid grid-cols-3 gap-1.5 mt-1.5 text-[9px] font-mono text-center text-red-300">
                <span className="bg-red-950 px-1 py-0.5 rounded border border-red-900">GPS: FLUTUANTE</span>
                <span className="bg-red-950 px-1 py-0.5 rounded border border-red-900">SENSÕES: SOB FISÃO</span>
                <span className="bg-red-950 px-1 py-0.5 rounded border border-red-900">REDES: SOB INSTABILIDADE</span>
              </div>
            </div>

            {/* Relatório Didático */}
            <div className="text-[9.5px] leading-relaxed font-sans text-slate-300 bg-slate-900/50 p-2.5 rounded border border-slate-800">
              <span className="font-bold text-red-400 block mb-1 uppercase font-mono tracking-wider text-[8.5px]">RELATÓRIO DIDÁTICO</span>
              "A magnetosfera foi desativada na simulação. Sem essa barreira natural, partículas carregadas do vento solar atingem diretamente a atmosfera terrestre. O aumento da radiação provoca aquecimento atmosférico, maior exposição à radiação cósmica, perturbações em satélites, GPS e sistemas elétricos. Esta representação visual demonstra a importância do campo magnético terrestre para a proteção da biosfera."
            </div>

            {/* Observação Científica */}
            <div className="text-[9px] italic leading-relaxed font-sans text-amber-300/90 bg-amber-950/30 p-2 rounded border border-amber-900/40">
              <span className="font-bold uppercase tracking-wider text-[8px] block mb-0.5">⚠️ OBSERVAÇÃO CIENTÍFICA:</span>
              "Esta é uma simulação didática. Na realidade, a Terra não entraria em combustão instantaneamente, porém sofreria aumento significativo da radiação incidente e impactos severos sobre a atmosfera, tecnologias e ecossistemas."
            </div>
          </div>
        )}
      </div>

      {/* 2. REMADE PORTABLE PROBE & ATMOSPHERIC PROFILE CARD */}
      <div id="atmospheric-visual" className="border border-slate-800 bg-slate-950/85 rounded-xl p-5 flex flex-col justify-between min-h-[520px] shadow-lg">
        
        {/* Title Block */}
        <div className="text-center mb-3 flex-none border-b border-slate-800/80 pb-3">
          <h3 className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center justify-center gap-1.5 leading-none">
            <Thermometer className="w-4 h-4 text-cyan-400 animate-pulse" />
            PERFIL ATMOSFÉRICO VERTICAL
          </h3>
          <p className="text-[10px] text-slate-400 mt-1 uppercase font-mono tracking-wider">
            Análise da estabilidade atmosférica e dispersão de poluentes
          </p>
        </div>

        {/* Animated Slices Atmospheric Column Illustration */}
        <div className="bg-slate-900/40 rounded-lg border border-slate-900/80 p-2.5 my-1 relative flex flex-col justify-center min-h-[230px]">
          {/* Animated SVG Illustration of the Atmosphere layers */}
          <svg className="w-full h-[220px]" viewBox="0 0 320 220">
            <defs>
              <style>{`
                @keyframes floatCloud {
                  0% { transform: translateX(0px); }
                  50% { transform: translateX(12px); }
                  100% { transform: translateX(0px); }
                }
                @keyframes riseVapor {
                  0% { stroke-dashoffset: 40; opacity: 0.15; }
                  50% { opacity: 0.7; }
                  100% { stroke-dashoffset: 0; opacity: 0.15; }
                }
                @keyframes smokeNormal {
                  0% { transform: translate(0, 0) scale(0.6); opacity: 0.9; fill: #64748b; }
                  45% { transform: translate(-12px, -35px) scale(1.0); opacity: 0.7; fill: #475569; }
                  90% { transform: translate(-30px, -85px) scale(1.6); opacity: 0.2; fill: #cbd5e1; }
                  100% { transform: translate(-35px, -95px) scale(1.8); opacity: 0; fill: #cbd5e1; }
                }
                @keyframes smokeInversion {
                  0% { transform: translate(0, 0) scale(0.6); opacity: 0.9; fill: #e2e8f0; }
                  35% { transform: translate(-8px, -18px) scale(0.9); opacity: 0.82; fill: #94a3b8; }
                  100% { transform: translate(-70px, -22px) scale(1.5); opacity: 0; fill: #475569; }
                }
                @keyframes windNormal {
                  0% { stroke-dashoffset: 80; }
                  100% { stroke-dashoffset: 0; }
                }
                @keyframes pulseLid {
                  0% { opacity: 0.4; }
                  50% { opacity: 0.8; }
                  100% { opacity: 0.4; }
                }
                .animated-cloud {
                  animation: floatCloud 8s ease-in-out infinite;
                }
                .animated-vapor {
                  stroke-dasharray: 6 3;
                  animation: riseVapor 3.5s linear infinite;
                }
                .animated-wind {
                  stroke-dasharray: 8 5;
                  animation: windNormal 4s linear infinite;
                }
                .pulsing-lid-line {
                  animation: pulseLid 2s ease-in-out infinite;
                }
              `}</style>

              {/* Atmospheric layer gradients */}
              <linearGradient id="layer-topo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#020617" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="layer-meio" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>
              <linearGradient id="layer-nuvem" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="layer-clp" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#022c22" />
              </linearGradient>
            </defs>

            {/* BACKGROUND LAYER GRADIENTS */}
            {/* Topo da Atmosfera (25 to 65) */}
            <rect x="68" y="25" width="224" height="42" fill="url(#layer-topo)" rx="2" />
            
            {/* Região de Nuvens / Meio (67 to 158) */}
            <rect x="68" y="67" width="224" height="91" fill="url(#layer-meio)" rx="2" />
            
            {/* Camada de Umidade / Nuvem (158 to 180) */}
            <rect x="68" y="158" width="224" height="22" fill="url(#layer-nuvem)" rx="2" />

            {/* Camada Limite Planetária / CLP (180 to 200) */}
            <rect x="68" y="180" width="224" height="20" fill="url(#layer-clp)" rx="2" />

            {/* 1. ATMOSPHERE TEXT LABELS */}
            {/* Topo */}
            <text x="76" y="42" fill="#94a3b8" fontSize="6.5" fontWeight="bold" fontFamily="monospace">☀️ TOPO DA ATMOSFERA (5km)</text>
            {/* Meio */}
            <text x="76" y="85" fill="#38bdf8" fontSize="6.5" fontWeight="bold" fontFamily="monospace">☁️ REGIÃO DE NUVENS (2.5km)</text>
            {/* Nuvem/LCL */}
            <text x="76" y="172" fill="#cbd5e1" fontSize="6.5" fontWeight="bold" fontFamily="monospace">🌫️ CAMADA DE UMIDADE / LCL (442m)</text>
            {/* CLP & Ground */}
            <text x="76" y="193" fill="#a7f3d0" fontSize="6" fontWeight="bold" fontFamily="monospace" opacity="0.8">🌍 SUPERFÍCIE (0-400m)</text>

            {/* 2. DYNAMIC PHYSICS SIMULATION GRAPHICS */}
            
            {/* Dynamic Clouds Formations based on humidity */}
            <g className="animated-cloud">
              {/* Dynamic cloud sized or opacified based on humidity */}
              <path d="M 170 85 Q 180 75 195 80 Q 210 75 220 85 Q 230 90 220 100 L 170 100 Z" 
                    fill="#f1f5f9" 
                    opacity={humidity > 70 ? 0.9 : humidity > 45 ? 0.6 : 0.2} 
                    style={{ transition: 'opacity 0.5s' }} />
              <path d="M 120 115 Q 128 107 138 111 Q 148 107 155 115 Q 163 119 155 127 L 120 127 Z" 
                    fill="#e2e8f0" 
                    opacity={humidity > 55 ? 0.8 : 0.4} 
                    style={{ transition: 'opacity 0.5s' }} />
            </g>

            {/* Rising Vapor Movement */}
            <g>
              <path d="M 95 198 Q 90 178 95 160" fill="none" stroke="#22d3ee" strokeWidth="1" className="animated-vapor" />
              <path d="M 140 198 Q 145 174 138 154" fill="none" stroke="#22d3ee" strokeWidth="1" className="animated-vapor" style={{ animationDelay: '1.2s' }} />
              <path d="M 185 198 Q 180 176 190 156" fill="none" stroke="#22d3ee" strokeWidth="1" className="animated-vapor" style={{ animationDelay: '2.4s' }} />
              <path d="M 230 198 Q 235 175 228 152" fill="none" stroke="#22d3ee" strokeWidth="1" className="animated-vapor" style={{ animationDelay: '0.6s' }} />
            </g>

            {/* Correntes de Ar (Wind / Convection / Inversion) */}
            {hasInversion ? (
              <g>
                {/* Visual "Tampa" / Thermal Inversion Lid line at CLP (180px Y coordinate) */}
                <line x1="68" y1="180" x2="292" y2="180" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="3 3" className="pulsing-lid-line" />
                <rect x="110" y="174" width="140" height="9" rx="1.5" fill="#78350f" opacity="0.9" />
                <text x="180" y="181" fill="#fef3c7" fontSize="5.5" fontWeight="extrabold" fontFamily="sans-serif" textAnchor="middle">BLOQUEIO TÉRMICO (INVERSÃO ATIVA) 400m</text>
                
                {/* Horizontal restricted wind vector */}
                <path d="M 85 190 Q 180 186 270 190" fill="none" stroke="#f59e0b" strokeWidth="1" className="animated-wind" />
              </g>
            ) : (
              <g>
                {/* Upwards convection loops indicating free vertical mixing */}
                <path d="M 110 195 Q 100 130 120 75" fill="none" stroke="#38bdf8" strokeWidth="1" className="animated-wind" opacity="0.6" />
                <path d="M 215 195 Q 225 130 205 75" fill="none" stroke="#38bdf8" strokeWidth="1" className="animated-wind" style={{ animationDelay: '2s' }} opacity="0.6" />
                <text x="160" y="110" fill="#38bdf8" fontSize="6.5" fontWeight="bold" fontFamily="monospace" textAnchor="middle" opacity="0.4" className="animate-pulse">CONVECÇÃO ATIVA</text>
              </g>
            )}

            {/* Pollutants Chimney Smoke - Factory base drawing */}
            <g>
              {/* Forest outline canopy */}
              <path d="M 68 200 C 80 196, 95 196, 110 200 C 130 195, 150 195, 170 200 C 185 197, 205 197, 220 200 Z" fill="#064e3b" opacity="0.85" />
              <path d="M 68 200 Q 150 194 292 200 L 292 220 L 68 220 Z" fill="#042f1a" />

              {/* Trees */}
              <g fill="#059669" opacity="0.75">
                <polygon points="80,200 83,193 86,200" />
                <polygon points="120,201 124,192 128,201" />
                <polygon points="175,200 179,191 183,200" />
              </g>

              {/* Steel Factory / Chimney at Paragominas */}
              <rect x="250" y="196" width="10" height="10" fill="#334155" />
              <rect x="256" y="185" width="4" height="12" fill="#475569" />
              <rect x="255" y="183" width="6" height="2" fill="#1e293b" />
              
              {/* Animated Smoke particles based on physics stability */}
              {hasInversion ? (
                <g style={{ transform: 'translate(258px, 183px)' }}>
                  {/* Trapped and flattened horizontal plume */}
                  <circle cx="0" cy="0" r="3.5" style={{ animation: 'smokeInversion 3.5s linear infinite' }} />
                  <circle cx="0" cy="0" r="4.2" style={{ animation: 'smokeInversion 3.5s linear infinite', animationDelay: '1.1s' }} />
                  <circle cx="0" cy="0" r="5" style={{ animation: 'smokeInversion 3.5s linear infinite', animationDelay: '2.2s' }} />
                </g>
              ) : (
                <g style={{ transform: 'translate(258px, 183px)' }}>
                  {/* Rising and dispersing vertical smoke */}
                  <circle cx="0" cy="0" r="3.5" style={{ animation: 'smokeNormal 4.5s linear infinite' }} />
                  <circle cx="0" cy="0" r="4.5" style={{ animation: 'smokeNormal 4.5s linear infinite', animationDelay: '1.5s' }} />
                  <circle cx="0" cy="0" r="5.5" style={{ animation: 'smokeNormal 4.5s linear infinite', animationDelay: '3s' }} />
                </g>
              )}
            </g>

            {/* 3. GENERATIVE CLICKABLE / HOVER LAYERS */}
            {/* Topo da Atmosfera target area */}
            <g onClick={() => setProbeZ(5000)} className="cursor-pointer group">
              <rect x="68" y="25" width="224" height="42" fill="transparent" />
              <rect x="68" y="25" width="224" height="42" fill="#22d3ee" fillOpacity={probeZ >= 4000 ? 0.08 : 0} className="group-hover:fill-opacity-[0.12] transition-all" stroke="#22d3ee" strokeWidth="1.2" strokeOpacity={probeZ >= 4000 ? 0.4 : 0} />
            </g>

            {/* Região de Nuvens / Meio target area */}
            <g onClick={() => setProbeZ(2500)} className="cursor-pointer group">
              <rect x="68" y="67" width="224" height="91" fill="transparent" />
              <rect x="68" y="67" width="224" height="91" fill="#22d3ee" fillOpacity={(probeZ >= 1500 && probeZ < 4000) ? 0.08 : 0} className="group-hover:fill-opacity-[0.12] transition-all" stroke="#22d3ee" strokeWidth="1.2" strokeOpacity={(probeZ >= 1500 && probeZ < 4000) ? 0.4 : 0} />
            </g>

            {/* Camada de Umidade / Nuvem target area */}
            <g onClick={() => setProbeZ(442)} className="cursor-pointer group">
              <rect x="68" y="158" width="224" height="22" fill="transparent" />
              <rect x="68" y="158" width="224" height="22" fill="#22d3ee" fillOpacity={(probeZ >= 401 && probeZ < 1500) ? 0.08 : 0} className="group-hover:fill-opacity-[0.12] transition-all" stroke="#22d3ee" strokeWidth="1.2" strokeOpacity={(probeZ >= 401 && probeZ < 1500) ? 0.4 : 0} />
            </g>

            {/* Camada Limite Planetária (CLP) target area */}
            <g onClick={() => setProbeZ(400)} className="cursor-pointer group">
              <rect x="68" y="180" width="224" height="20" fill="transparent" />
              <rect x="68" y="180" width="224" height="20" fill="#22d3ee" fillOpacity={(probeZ > 150 && probeZ <= 400) ? 0.08 : 0} className="group-hover:fill-opacity-[0.12] transition-all" stroke="#22d3ee" strokeWidth="1.2" strokeOpacity={(probeZ > 150 && probeZ <= 400) ? 0.4 : 0} />
            </g>

            {/* Superfície/Solo target area */}
            <g onClick={() => setProbeZ(0)} className="cursor-pointer group">
              <rect x="68" y="200" width="224" height="20" fill="transparent" />
              <rect x="68" y="200" width="224" height="20" fill="#22d3ee" fillOpacity={probeZ <= 150 ? 0.08 : 0} className="group-hover:fill-opacity-[0.12] transition-all" stroke="#22d3ee" strokeWidth="1.2" strokeOpacity={probeZ <= 150 ? 0.4 : 0} />
            </g>

            {/* 4. DRONE / GLIDING TELEMETRY INDICATOR SENSOR BAR */}
            {(() => {
              const currentY = 200 - (probeZ / 5000) * 175;
              return (
                <g style={{ transition: 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }} className="pointer-events-none">
                  {/* Glowing thin reference line */}
                  <line x1="68" y1={currentY} x2="292" y2={currentY} stroke="#22d3ee" strokeWidth="1.2" strokeDasharray="3 1.5" />
                  
                  {/* Laser point dot */}
                  <circle cx="74" cy={currentY} r="5" fill="#22d3ee" fillOpacity="0.4" className="animate-ping" />
                  <circle cx="74" cy={currentY} r="2.5" fill="#22d3ee" />

                  {/* Glass panel altitude tracker */}
                  <g transform={`translate(230, ${currentY - 8})`}>
                    <rect x="0" y="0" width="58" height="15" rx="2" fill="#083344" fillOpacity="0.9" stroke="#22d3ee" strokeWidth="0.8" />
                    <text x="29" y="10" fill="#22d3ee" fontSize="8" fontWeight="extrabold" fontFamily="monospace" textAnchor="middle">
                      {probeZ}m
                    </text>
                  </g>
                </g>
              );
            })()}

            {/* Left Y scale Altitude ticks */}
            <g opacity="0.75">
              <text x="62" y="28" fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="end">5km</text>
              <line x1="64" y1="25" x2="68" y2="25" stroke="#475569" strokeWidth="1" />

              <text x="62" y="115" fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="end">2.5km</text>
              <line x1="64" y1="112.5" x2="68" y2="112.5" stroke="#475569" strokeWidth="1" />

              <text x="62" y="187" fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="end">400m</text>
              <line x1="64" y1="184.5" x2="68" y2="184.5" stroke="#475569" strokeWidth="1" />

              <text x="62" y="203" fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="end">0m</text>
              <line x1="64" y1="200" x2="68" y2="200" stroke="#475569" strokeWidth="1" />
            </g>
          </svg>
        </div>

        {/* New Didactic Atmospheric Layer Explanations */}
        {(() => {
          const getLayerDetails = (z: number) => {
            if (z <= 150) {
              return {
                id: 'solo',
                title: '🌍 Superfície Terrestre (Solo - 0m)',
                subtitle: 'Solo e Atividades Humanas',
                desc: 'Na superfície de Paragominas, o solo absorve a radiação solar e aquece a atmosfera por baixo. É onde são gerados os fluxos de calor latente (vapor d\'água) e as plumas poluidoras industriais.',
                dynamics: 'Por estar em contato direto com a terra, é a região mais vulnerável ao acúmulo de gases poluentes se houver Inversão Térmica.'
              };
            } else if (z < 442) {
              return {
                id: 'clp',
                title: '🌫️ Camada Limite Planetária - CLP (400m)',
                subtitle: 'Subcamada Friccional Fina',
                desc: hasInversion 
                  ? 'Atualmente, uma espessa inversão térmica atua como barreira estável a 400m. O ar quente bloqueia a dispersão de poluente, aprisionando poeira e fumaça no nível do solo em Paragominas.' 
                  : 'Sob convecção normal equatorial, esta camada apresenta alta turbulência devido ao atrito do vento com a floresta e edifícios, misturando calor e gases.',
                dynamics: hasInversion 
                  ? '⚠️ ALERTA: Retenção absoluta de poeira e gases tóxicos.' 
                  : '✓ Dispersão inicial por turbulência térmica ativa.'
              };
            } else if (z < 1500) {
              return {
                id: 'nuvem',
                title: '☁️ Região de Nuvens (442m / LCL)',
                subtitle: 'Nível de Condensação por Levantamento',
                desc: 'Altitude média onde a temperatura cai até se igualar ao Ponto de Orvalho, saturando o vapor d\'água. O vapor invisível muda de fase física, convertendo-se em microgotículas líquidas que dão origem a nuvens cúmulos.',
                dynamics: 'Zona de transição termodinâmica crucial para a precipitação na Amazônia Oriental.'
              };
            } else if (z < 4000) {
              return {
                id: 'meio',
                title: '☁️ Atmosfera Livre Média (Meio - 2.5km)',
                subtitle: 'Troposfera Equatorial de Altos Ventos',
                desc: 'Livre da fricção superficial terrestre. Dominada por fortes ventos e nuvens convectivas profundas. Poluentes que ultrapassam a CLP nesta altitude espalham-se a grandes distâncias continentais.',
                dynamics: 'Forte cisalhamento e ventos de escala sinótica diluem qualquer pluma residual.'
              };
            } else {
              return {
                id: 'topo',
                title: '☀️ Topo da Atmosfera (topo - 5km)',
                subtitle: 'Troposfera Superior / Fronteira Fria',
                desc: 'Camada rarefeita (~500 hPa) e gélida. Aqui ocorrem os principais fluxos de radiação térmica de ondas longas em direção ao espaço, regulando a temperatura global.',
                dynamics: 'Ar extremamente estável e seco, sem influência do microclima florestal direto.'
              };
            }
          };

          const info = getLayerDetails(probeZ);
          return (
            <div id="didactic-layer-explanation" className="bg-slate-900/60 p-4 rounded-xl border border-slate-800/80 my-2 shadow-inner transition-all flex flex-col gap-2">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                <span className="text-lg leading-none">{info.title.split(' ')[0]}</span>
                <div>
                  <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-widest">{info.title.substring(info.title.indexOf(' ') + 1)}</h4>
                  <span className="text-[8px] text-slate-500 font-mono block uppercase">{info.subtitle}</span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-justify mt-1">
                <div>
                  <span className="text-[8px] font-mono text-slate-500 block uppercase mb-1">FENÔMENO GERAL</span>
                  <p className="text-[10px] text-slate-300 leading-relaxed font-sans">{info.desc}</p>
                </div>
                <div className="bg-slate-950/40 p-2.5 rounded border border-slate-900">
                  <span className="text-[8px] font-mono text-amber-500 block uppercase mb-1">COMPORTAMENTO DINÂMICO</span>
                  <p className="text-[10px] text-amber-100/90 leading-relaxed font-sans font-medium">{info.dynamics}</p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Preset Altitude Triggers and Slider controls combined compactly */}
        <div className="flex-none bg-slate-900/30 p-2.5 rounded-lg border border-slate-900 space-y-2 mt-1">
          
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => setProbeZ(0)}
              className={`text-[8.5px] font-mono py-1 rounded border cursor-pointer text-center transition-all ${
                probeZ === 0 ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold' : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              Solo (0m)
            </button>
            <button
              type="button"
              onClick={() => setProbeZ(400)}
              className={`text-[8.5px] font-mono py-1 rounded border cursor-pointer text-center transition-all ${
                probeZ === 400 ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold' : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              CLP (400m)
            </button>
            <button
              type="button"
              onClick={() => setProbeZ(442)}
              className={`text-[8.5px] font-mono py-1 rounded border cursor-pointer text-center transition-all ${
                probeZ === 442 ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold' : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
              title="Ajustar para a altitude do LCL (442m)"
            >
              Nuvem (442m)
            </button>
            <button
              type="button"
              onClick={() => setProbeZ(2500)}
              className={`text-[8.5px] font-mono py-1 rounded border cursor-pointer text-center transition-all ${
                probeZ === 2500 ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold' : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              Meio (2.5k)
            </button>
            <button
              type="button"
              onClick={() => setProbeZ(5000)}
              className={`text-[8.5px] font-mono py-1 rounded border cursor-pointer text-center transition-all ${
                probeZ === 5000 ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold' : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              Topo (5km)
            </button>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <span className="text-[8.5px] font-mono text-slate-500 uppercase tracking-widest block whitespace-nowrap leading-none">
              Ajuste de Altitude:
            </span>
            <input
              type="range"
              min={0}
              max={5000}
              step={50}
              value={probeZ}
              onChange={(e) => setProbeZ(Number(e.target.value))}
              className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400 focus:outline-none"
            />
            <span className="text-[10px] font-mono text-cyan-300 font-extrabold whitespace-nowrap leading-none block w-14 text-right">
              {probeZ.toLocaleString('pt-BR')} m
            </span>
          </div>

        </div>

      </div>

    </div>
  );
}
