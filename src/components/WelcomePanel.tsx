import React from 'react';
import { 
  Compass, Thermometer, Wind, RefreshCw, Zap, ShieldAlert, Award 
} from 'lucide-react';
import { 
  SimulationParams, MonitoringType, ExplanationLevel, TempUnit, PressUnit 
} from '../types';

interface WelcomePanelProps {
  onSimulate: (params: Omit<SimulationParams, 'id' | 'timestamp'>) => void;
  isLoading: boolean;
  historyKeys: number;
}

export default function WelcomePanel({ onSimulate, isLoading, historyKeys }: WelcomePanelProps) {
  // Local state holding the input form values
  const [temperature, setTemperature] = React.useState<number>(25);
  const [tempUnit, setTempUnit] = React.useState<TempUnit>('C');
  const [pressure, setPressure] = React.useState<number>(1013.25);
  const [pressUnit, setPressUnit] = React.useState<'hPa'>('hPa'); // Simple selector
  const [humidity, setHumidity] = React.useState<number>(75);
  const [geomagneticField, setGeomagneticField] = React.useState<number>(45);
  const [monitoringType, setMonitoringType] = React.useState<MonitoringType>('integrated');
  const [explanationLevel, setExplanationLevel] = React.useState<ExplanationLevel>('university');
  const [isProfessorMode, setIsProfessorMode] = React.useState<boolean>(true);

  // Quick reset to standard terrestrial constants
  const resetToStandard = () => {
    setTemperature(25);
    setTempUnit('C');
    setPressure(1013.3);
    setPressUnit('hPa');
    setHumidity(75);
    setGeomagneticField(45);
    setMonitoringType('integrated');
    setExplanationLevel('university');
    setIsProfessorMode(true);
  };

  // Convert and estimate live conversion values to keep the student informed
  const liveKelvin = tempUnit === 'C' ? (temperature + 273.15).toFixed(2) : temperature;
  const liveCelsius = tempUnit === 'K' ? (temperature - 273.15).toFixed(2) : temperature;
  const livePa = pressure * 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSimulate({
      temperature: Number(temperature),
      tempUnit,
      pressure: Number(pressure),
      pressUnit,
      humidity: Number(humidity),
      geomagneticField: Number(geomagneticField),
      monitoringType,
      explanationLevel,
      isProfessorMode
    });
  };

  return (
    <div id="welcome-panel" className="border border-slate-800 bg-slate-900/40 backdrop-blur-md rounded-2xl p-6 shadow-2xl relative overflow-hidden">
      {/* Decorative background badge */}
      <div className="absolute -right-16 -top-16 w-48 h-48 rounded-full bg-emerald-500/5 blur-3xl pointer-events-none" />
      <div className="absolute -left-16 -bottom-16 w-48 h-48 rounded-full bg-blue-500/5 blur-3xl pointer-events-none" />

      {/* Flag / Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-5 mb-6 gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full font-mono uppercase tracking-widest border border-emerald-500/20">
              📍 Paragominas – Pará – Brasil
            </span>
            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full font-mono uppercase tracking-widest border border-blue-500/20">
              Lat: 2,99° S | Long: 47,35° W
            </span>
          </div>
          <h2 className="text-xl font-sans font-semibold text-slate-100 tracking-tight flex items-center gap-2">
            🌎 GeoClima Ambiente
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Monitoramento de Variáveis Geomagnéticas e Ambientais de Paragominas – PA
          </p>
        </div>
        
        {/* Quick Reset Button */}
        <button
          type="button"
          onClick={resetToStandard}
          className="text-xs font-mono px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-950/40 hover:bg-slate-950 text-slate-400 hover:text-emerald-400 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          title="Restaurar constantes de referências terrestres padrão"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Redefinição Rápida
        </button>
      </div>

      {/* Official Greeting Banner */}
      <div id="paragominas-welcome-banner" className="bg-emerald-950/20 border border-emerald-900/30 p-4 rounded-xl mb-6 text-slate-300">
        <p className="text-sm font-sans leading-relaxed">
          📍 <span className="font-semibold text-emerald-400">Estação Territorial de Paragominas – PA</span> | Bem-vindo ao <strong>GeoClima Ambiente</strong>.
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Este sistema científico é dedicado ao monitoramento ambiental, climático e geomagnético sob influência direta da Amazônia Oriental e da Anomalia Magnética do Atlântico Sul (AMAS). Insira ou ajuste as variáveis atmosféricas abaixo para simular as respostas físicas territoriais.
        </p>
      </div>

      {/* Parameter Entry Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          {/* Temperature Input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Temperatura Atmosférica</span>
              <span className="text-[10px] font-mono text-slate-500">
                Aprox: {tempUnit === 'C' ? `${liveKelvin} K` : `${liveCelsius} °C`}
              </span>
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.01"
                required
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 text-sm font-mono focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                placeholder="Ex: 25"
              />
              <div className="flex bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    if (tempUnit === 'K') {
                      setTempUnit('C');
                      setTemperature(parseFloat((temperature - 273.15).toFixed(2)));
                    }
                  }}
                  className={`px-2 py-1 text-xs font-mono rounded ${tempUnit === 'C' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/20' : 'text-slate-400'}`}
                >
                  °C
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (tempUnit === 'C') {
                      setTempUnit('K');
                      setTemperature(parseFloat((temperature + 273.15).toFixed(2)));
                    }
                  }}
                  className={`px-2 py-1 text-xs font-mono rounded ${tempUnit === 'K' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/20' : 'text-slate-400'}`}
                >
                  K
                </button>
              </div>
            </div>
            <span className="text-[10px] text-slate-500 leading-snug">
              Referência ambiente padrão: <span className="font-mono text-slate-400">25°C / 298.15K</span>.
            </span>
          </div>

          {/* Atmospheric Pressure Input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Pressão Atmosférica</span>
              <span className="text-[10px] font-mono text-slate-500">
                {livePa.toLocaleString()} Pa
              </span>
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.1"
                required
                value={pressure}
                onChange={(e) => setPressure(Number(e.target.value))}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 text-sm font-mono focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                placeholder="Ex: 1013.25"
              />
              <div className="flex items-center px-3 bg-slate-950 text-slate-400 text-xs font-mono border border-slate-800 rounded-lg">
                hPa
              </div>
            </div>
            <span className="text-[10px] text-slate-500 leading-snug">
              Padrão ao nível do mar: <span className="font-mono text-slate-400">1013.25 hPa</span>.
            </span>
          </div>

          {/* Humidity Slider Panel */}
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                Umidade Relativa do Ar (%)
              </label>
              <span className="text-xs font-mono text-slate-100 font-bold bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                {humidity}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="100"
                value={humidity}
                onChange={(e) => setHumidity(Number(e.target.value))}
                className="flex-1 accent-emerald-500 h-1 bg-slate-950 rounded-lg cursor-pointer"
              />
            </div>
            <span className="text-[10px] text-slate-500 leading-snug">
              Influencia a taxa de evapotranspiração da floresta e a estabilidade convectiva da umidade na bacia amazônica.
            </span>
          </div>

          {/* Geomagnetic Field Input */}
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>{"Intensidade do Campo Geomagnético ($B_\\oplus$, $\\mu\\text{T}$)"}</span>
              <span className="text-[10px] font-mono text-slate-500">
                {geomagneticField} μT ↔ {(geomagneticField * 1e-6).toExponential(2)} T
              </span>
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={geomagneticField}
              onChange={(e) => setGeomagneticField(Number(e.target.value))}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 text-sm font-mono focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              placeholder="Ex: 45.0"
            />
            <div className="grid grid-cols-2 gap-2 mt-1">
              <button
                type="button"
                onClick={() => setGeomagneticField(23.5)}
                className="text-[9px] font-mono rounded bg-slate-950 p-1 text-slate-400 border border-slate-800/80 text-left hover:border-blue-500/40 hover:text-blue-300 cursor-pointer"
                title="Minimizar para Anomalia do Atlântico Sul (AMAS) no Pará"
              >
                ● 23.5 μT (Incentivo AMAS)
              </button>
              <button
                type="button"
                onClick={() => setGeomagneticField(45.0)}
                className="text-[9px] font-mono rounded bg-slate-950 p-1 text-slate-400 border border-slate-800/80 text-left hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
                title="Média geomagnética para o território brasileiro"
              >
                ● 45.0 μT (Médio Terrestre)
              </button>
            </div>
            <span className="text-[10px] text-slate-500 leading-snug col-span-2">
              Médias planetárias comuns: <span className="font-mono text-slate-400">25 a 65 μT</span>. Valores fora desta faixa podem indicar distúrbios solares extremos ou anomalias geofísicas magnéticas locais.
            </span>
          </div>

        </div>

        {/* Monitoring Categories Dropdown */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
            <span>Tipo de Monitoramento Solicitado</span>
          </label>
          <select
            value={monitoringType}
            onChange={(e) => setMonitoringType(e.target.value as MonitoringType)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 text-sm focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none cursor-pointer"
          >
            <option value="climatic">Monitoramento Climático (Térmico/Fluido)</option>
            <option value="geomagnetic">Monitoramento Geomagnético (Vetor de Escudo/AMAS)</option>
            <option value="air_quality">Controle de Qualidade do Ar (Poluição/Dispersão de Gases)</option>
            <option value="agriculture">Monitoramento de Ecossistemas Agropecuários e Silvicultura</option>
            <option value="integrated">Análise Ambiental Integrada (Paragominas Monitoramento)</option>
          </select>
        </div>

        {/* Educational Level Selection Grid */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
            <span>Nível de Explicação Científica</span>
            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Pedagogia Física</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'basic', label: 'Básico', desc: 'Visual, analogias e conceitos gerais' },
              { id: 'university', label: 'Universitário', desc: 'Física aplicada e equações' }
            ].map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setExplanationLevel(lvl.id as ExplanationLevel)}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  explanationLevel === lvl.id 
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-lg shadow-emerald-500/5' 
                    : 'bg-slate-950/80 border-slate-800 hover:border-slate-700 text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">{lvl.label}</div>
                <div className="text-[9px] text-slate-400 mt-0.5 mt-1 leading-snug">{lvl.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Professor Mode toggle */}
        <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
          <div className="flex gap-2.5 items-start">
            <Award className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs font-semibold text-slate-200 block">Ativar Modo Professor (Banca Examinadora)</span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Desafia você com uma pergunta científica rigorosa baseada na simulação atual para testar seus conhecimentos.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsProfessorMode(!isProfessorMode)}
            className={`w-11 h-6 rounded-full p-1 transition-colors cursor-pointer ${isProfessorMode ? 'bg-emerald-500' : 'bg-slate-800'}`}
          >
            <div className={`w-4 h-4 rounded-full bg-slate-950 transition-transform ${isProfessorMode ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-sm font-semibold rounded-xl py-3 shadow-lg shadow-emerald-600/15 flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
              <span>Processando Equações e Modelos Climáticos...</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4 text-slate-950 fill-current" />
              <span>Calcular & Simular Diagnóstico Ambiental</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
