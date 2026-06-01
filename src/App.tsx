import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Shield, Compass, Thermometer, Wind, AlertTriangle, Award, 
  History, Terminal, RefreshCw, Play, CheckCircle2, XCircle, 
  ArrowRight, BookOpen, Info, Activity, ShieldAlert, Cpu
} from 'lucide-react';
import ClimateCharts from './components/ClimateCharts';
import { generateUUID, formatTime, parseScientificResponse, renderMath } from './utils';
import { 
  SimulationParams, SimulationResult, SimulationHistoryEntry, DebugLog, MonitoringType, ExplanationLevel, TempUnit
} from './types';

export default function App() {
  const isHistoryLoadingRef = useRef<boolean>(false);

  // Input parameters state
  const [temperature, setTemperature] = useState<number>(28.5);
  const [tempUnit, setTempUnit] = useState<TempUnit>('C');
  const [pressure, setPressure] = useState<number>(1013.2);
  const [humidity, setHumidity] = useState<number>(82);
  const [geomagneticField, setGeomagneticField] = useState<number>(24.8);
  const [monitoringType, setMonitoringType] = useState<MonitoringType>('integrated');
  const [explanationLevel, setExplanationLevel] = useState<ExplanationLevel>('university');
  const [isProfessorMode, setIsProfessorMode] = useState<boolean>(true);

  // Active result state
  const [activeResult, setActiveResult] = useState<SimulationResult | null>(null);
  const [activeScenario, setActiveScenario] = useState<string>('');
  const [conversions, setConversions] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Chat / Custom Prompt input
  const [customPrompt, setCustomPrompt] = useState<string>('');

  // History state (hydrated from local storage)
  const [history, setHistory] = useState<SimulationHistoryEntry[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);

  // Diagnostic Logs state
  const [logs, setLogs] = useState<DebugLog[]>([]);
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  // Professor Student Submission state
  const [studentAnswer, setStudentAnswer] = useState<string>('');
  const [isEvaluatingPost, setIsEvaluatingPost] = useState<boolean>(false);
  const [professorFeedback, setProfessorFeedback] = useState<{ isCorrect: boolean; feedback: string } | null>(null);

  // UTC clock state (synchronized to mock university system time in UEPA format)
  const [systemTime, setSystemTime] = useState<string>('2026-05-29 | 15:00:42 UTC');

  // Trigger clock tick
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      // Format to Portuguese format matching academic timezone
      setSystemTime(
        now.toLocaleDateString('pt-BR', { year: 'numeric', month: 'short', day: '2-digit' }).toUpperCase() + 
        ' | ' + 
        now.toLocaleTimeString('pt-BR', { hour12: false }) + ' UTC'
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Helper to append a diagnostic log
  const pushLog = (type: 'info' | 'warning' | 'error' | 'api', message: string) => {
    const newLog: DebugLog = {
      id: generateUUID(),
      timestamp: new Date().toLocaleTimeString('pt-BR'),
      type,
      message
    };
    setLogs(prev => [...prev.slice(-30), newLog]); // Keep last 30 logs
  };

  // Auto scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Load history on mount
  useEffect(() => {
    isHistoryLoadingRef.current = true;
    const saved = localStorage.getItem('geoclima_history_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHistory(parsed);
        if (parsed.length > 0) {
          // Select newest
          setActiveResult(parsed[0].result);
          setSelectedHistoryId(parsed[0].id);
          pushLog('info', `Histórico de simulações restaurado (${parsed.length} registros).`);
        }
      } catch (e) {
        console.error("Falha ao analisar histórico do localStorage", e);
      }
    } else {
      // Add a couple of beautiful mock items if history is empty
      const initialLogs = [
        { id: '1', timestamp: '15:00:12', type: 'info', message: 'SISTEMA GEOCLIMA INICIALIZADO...' },
        { id: '2', timestamp: '15:00:14', type: 'info', message: 'CALIBRANDO B-FIELD EM PARAGOMINAS-PA (24.8 uT)' },
        { id: '3', timestamp: '15:00:15', type: 'info', message: 'CONEXÃO SENSORIAL ESTABELECIDA: SUCCESS' },
        { id: '4', timestamp: '15:00:18', type: 'info', message: 'PROCESSANDO GRADIENTES DE ENTALPIA AUTOMÁTICOS' },
        { id: '5', timestamp: '15:00:30', type: 'info', message: 'ESTAÇÃO GEOCLIMA PARAGOMINAS CALIBRADA E OPERACIONAL.' }
      ] as DebugLog[];
      setLogs(initialLogs);
      
      // Since no history items to set activeResult, let's run a default client simulation
      const defaultClient = getClientFallbackSimulation(
        28.5,
        'C',
        1013.2,
        82,
        24.8,
        'integrated',
        'university',
        true
      );
      setActiveResult(defaultClient);
    }
    
    setTimeout(() => {
      isHistoryLoadingRef.current = false;
    }, 150);
  }, []);

  // Sync history to local storage
  const saveHistoryToStorage = (updatedList: SimulationHistoryEntry[]) => {
    localStorage.setItem('geoclima_history_v2', JSON.stringify(updatedList));
    setHistory(updatedList);
  };

  // Real-time automatic recalculation of simulation results and conversions when parameters are updated
  useEffect(() => {
    if (isHistoryLoadingRef.current || isLoading) return;

    // Run the high-fidelity local scientific calculation immediately
    const realTimeResult = getClientFallbackSimulation(
      temperature,
      tempUnit,
      pressure,
      humidity,
      geomagneticField,
      monitoringType,
      explanationLevel,
      isProfessorMode,
      undefined,
      activeScenario || undefined
    );
    setActiveResult(realTimeResult);

    // Sync converted units in state for high-fidelity gage readouts
    const tempC = tempUnit === 'C' ? temperature : temperature - 273.15;
    const tempK = tempUnit === 'C' ? temperature + 273.15 : temperature;
    const hpa = pressure;
    const pa = hpa * 100;
    const bT = geomagneticField * 1e-6;

    setConversions({
      temp: {
        value: tempUnit === 'C' ? tempK : tempC,
        unit: tempUnit === 'C' ? 'K' : 'C',
        statement: tempUnit === 'C' 
          ? `T = ${temperature} °C corresponde a ${tempK.toFixed(1)} K no Sistema Internacional.`
          : `T = ${temperature} K corresponde a ${tempC.toFixed(1)} °C no Sistema Internacional.`
      },
      press: {
        value: pa,
        unit: 'Pa',
        statement: `P = ${pressure} hPa corresponde a ${pa.toFixed(0)} Pa (ou ${(pa / 101325).toFixed(4)} atm) de peso barométrico.`
      },
      mag: {
        value: bT,
        unit: 'T',
        statement: `B = ${geomagneticField} μT corresponde a ${bT.toExponential(4)} T (tesla) de indução geomagnética.`
      }
    });

  }, [temperature, tempUnit, pressure, humidity, geomagneticField, monitoringType, explanationLevel, isProfessorMode]);

  // Run scientific calculations locally for real-time dashboard inputs
  const currentTempCel = tempUnit === 'C' ? temperature : temperature - 273.15;
  const currentPressurePa = pressure * 100;

  // 1. Dew Point calculated using Tetens formula
  const computeDewPoint = (t: number, rh: number) => {
    const a = 17.27;
    const b = 237.7;
    const alpha = ((a * t) / (b + t)) + Math.log(rh / 100);
    return (b * alpha) / (a - alpha);
  };
  const localDewPoint = computeDewPoint(currentTempCel, humidity);

  // 2. Magnetic Flux estimate through standard aperture (say 15 m² sensor surface)
  const localFluxmWb = (geomagneticField * 15) / 1000;

  // 3. Convective Lift index heuristic (stability metric)
  let localStability = 'Estável (Inversão)';
  if (activeScenario === 'Radiação Solar Extrema') {
    localStability = 'Instabilidade Térmica';
  } else if (currentPressurePa < 101000 && currentTempCel > 27) {
    localStability = 'Instabilidade Convectiva';
  } else if (currentPressurePa >= 101000 && currentPressurePa <= 101500 && currentTempCel > 24) {
    localStability = 'Neutro / Transição';
  } else if (currentPressurePa > 101500) {
    localStability = 'Estabilidade Barométrica';
  }

  // 4. Flood and Extreme Weather Risk index approximation
  const baseRiskIndex = Math.min(
    100,
    Math.max(
      5,
      Math.round(
        (humidity > 80 ? (humidity - 80) * 3 : 0) + 
        (currentTempCel > 30 ? (currentTempCel - 30) * 4 : 0) + 
        (geomagneticField < 25 || geomagneticField > 100 ? 25 : 0) +
        (currentPressurePa < 100800 ? 30 : 0)
      )
    )
  );
  const localRiskIndex = activeScenario === 'Radiação Solar Extrema' ? 90 : baseRiskIndex;

  // Interpretation logic for Dew Point
  let dewPointInterpretation = "Baixo potencial de condensação";
  let dewPointStatus: 'stable' | 'attention' | 'moderate' | 'critical' = 'stable';
  if (activeScenario === 'Radiação Solar Extrema') {
    dewPointInterpretation = "Tendência de aumento da evaporação";
    dewPointStatus = 'attention';
  } else if (humidity >= 85) {
    dewPointInterpretation = "Próximo da saturação atmosférica";
    dewPointStatus = 'moderate';
  } else if (humidity >= 65) {
    dewPointInterpretation = "Formação de nuvens favorecida";
    dewPointStatus = 'attention';
  } else {
    dewPointInterpretation = "Baixo potencial de condensação";
    dewPointStatus = 'stable';
  }

  // Interpretation logic for Magnetic Flux
  let magneticFluxInterpretation = "Campo geomagnético estável";
  let magneticFluxStatus: 'stable' | 'attention' | 'moderate' | 'critical' = 'stable';
  if (activeScenario === 'Radiação Solar Extrema') {
    magneticFluxInterpretation = "Perturbação Geomagnética Elevada";
    magneticFluxStatus = 'critical';
  } else if (geomagneticField < 21) {
    magneticFluxInterpretation = "Influência severa da AMAS";
    magneticFluxStatus = 'critical';
  } else if (geomagneticField < 25) {
    magneticFluxInterpretation = "Influência moderada da AMAS";
    magneticFluxStatus = 'moderate';
  } else if (geomagneticField >= 25 && geomagneticField < 35) {
    magneticFluxInterpretation = "Baixa perturbação magnética";
    magneticFluxStatus = 'stable';
  } else if (geomagneticField >= 35 && geomagneticField <= 48) {
    magneticFluxInterpretation = "Campo geomagnético estável";
    magneticFluxStatus = 'stable';
  } else {
    magneticFluxInterpretation = "Fluxo elevado";
    magneticFluxStatus = 'attention';
  }

  // Interpretation logic for Atmospheric Stability
  let stabilityInterpretation = "Estabilidade geral";
  let stabilityStatus: 'stable' | 'attention' | 'moderate' | 'critical' = 'stable';
  if (activeScenario === 'Radiação Solar Extrema') {
    stabilityInterpretation = "Instabilidade Térmica";
    stabilityStatus = 'critical';
  } else if (localStability === 'Instabilidade Convectiva') {
    if (humidity > 75) {
      stabilityInterpretation = "Potencial de formação de nuvens";
      stabilityStatus = 'critical';
    } else {
      stabilityInterpretation = "Instabilidade convectiva moderada";
      stabilityStatus = 'moderate';
    }
  } else if (localStability === 'Neutro / Transição') {
    stabilityInterpretation = "Atmosfera em transição";
    stabilityStatus = 'stable';
  } else if (localStability === 'Estável (Inversão)') {
    stabilityInterpretation = "Atmosfera em transição";
    stabilityStatus = 'attention';
  } else if (localStability === 'Estabilidade Barométrica') {
    stabilityInterpretation = "Boa dispersão de poluentes";
    stabilityStatus = 'stable';
  }

  // Interpretation logic for Flood Risk
  let floodRiskInterpretation = "Risco hidrometeorológico reduzido";
  let floodRiskStatus: 'stable' | 'attention' | 'moderate' | 'critical' = 'stable';
  if (activeScenario === 'Radiação Solar Extrema') {
    floodRiskInterpretation = "Elevado";
    floodRiskStatus = 'critical';
  } else if (localRiskIndex <= 20) {
    floodRiskInterpretation = "Risco hidrometeorológico reduzido";
    floodRiskStatus = 'stable';
  } else if (localRiskIndex > 20 && localRiskIndex <= 45) {
    floodRiskInterpretation = "Condição favorável";
    floodRiskStatus = 'stable';
  } else if (localRiskIndex > 45 && localRiskIndex <= 75) {
    floodRiskInterpretation = "Necessita monitoramento";
    floodRiskStatus = 'attention';
  } else {
    floodRiskInterpretation = "Atenção para chuvas intensas";
    floodRiskStatus = 'critical';
  }

  // Status visual renderer of badge
  const renderStatusBand = (status: 'stable' | 'attention' | 'moderate' | 'critical') => {
    switch(status) {
      case 'stable':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
            <span>🟢 Estável</span>
          </span>
        );
      case 'attention':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
            <span>🟡 Atenção</span>
          </span>
        );
      case 'moderate':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
            <span>🟠 Moderado</span>
          </span>
        );
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-red-700 bg-red-50 px-1.5 py-0.5 rounded border border-red-200">
            <span>🔴 Crítico</span>
          </span>
        );
    }
  };

  // Full-fidelity client-side local fallback model in case of complete server offline or network issues
  const getClientFallbackSimulation = (
    temp: number,
    tUnit: TempUnit,
    press: number,
    hum: number,
    geo: number,
    mType: MonitoringType,
    expLevel: ExplanationLevel,
    isProf: boolean,
    promptText?: string,
    scenarioName?: string
  ) => {
    const tempC = tUnit === 'C' ? temp : temp - 273.15;
    const tempK = tUnit === 'C' ? temp + 273.15 : temp;
    const dp = (tempC - (100 - hum) / 5).toFixed(1);
    const density = ((press * 100) / (287.05 * tempK)).toFixed(3);
    const bT = geo * 1e-6;

    let physicsStr = '';
    let envStr = '';
    let question = '';
    let alerts: string[] = [];

    const isBasic = expLevel === 'basic';

    if (isBasic) {
      if (mType === "climatic") {
        physicsStr = `### Modo de Simulação Física Local Ativado\n\nNeste momento, as medições indicam uma temperatura de **${tempC.toFixed(1)} °C** (${tempK.toFixed(1)} K) e umidade de **${hum}%** em Paragominas. O ar se comporta como uma esponja: quando ele sobe e esfria, atinge o **ponto de orvalho** de **${dp} °C**, transformando vapor invisível em gotículas líquidas. É assim que nascem as chuvas de fim de tarde que refrescam nossa região amazônica.`;
        envStr = `Para o planejamento ambiental de Paragominas, estudar essas variações higrotérmicas ajuda a planejar bueiros e canais de drenagem. Como as chuvas equatoriais caem de forma muito concentrada, calibrar nossos sistemas previne alagamentos urbanos rápidos nas áreas baixas da cidade.`;
        question = `Imagine uma esponja de cozinha cheia de água representando nosso ar quente e úmido. Por que o resfriamento desse ar ao subir facilita a formação de chuvas rápidas da tarde em Paragominas?`;
        alerts = tempC > 31 
          ? ["● Calor forte aumentando o abafamento na zona urbana de Paragominas.", "● Maior probabilidade de chuvas convectivas rápidas no fim da tarde."]
          : ["● Clima típico de Paragominas estável e confortável para amostragem."];
      } else if (mType === "geomagnetic") {
        physicsStr = `### Modo de Simulação Física Local Ativado\n\nO campo magnético de **${geo.toFixed(1)} µT** funciona como um **escudo invisível** em volta da Terra! Ele desvia as partículas elétricas nocivas sopradas pelo Sol. Como Paragominas está sob a influência da **Anomalia Magnética do Atlântico Sul (AMAS)**, nosso escudo de defesa é ligeiramente mais fraco nesta parte do planeta, exigindo maior cuidado científico.`;
        envStr = `Engenheiros ambientais acompanham esse escudo para garantir que satélites e GPS industriais funcionem sem erros. Se a blindagem magnética enfraquecer muito, a precisão das coordenadas de GPS para delimitar áreas de desmatamento florestal na Amazônia Oriental pode decair substancialmente.`;
        question = `Como o escudo magnético terrestre protege as redes de sensores, satélites de imageamento e o GPS de campo de engenheiros ambientais no estado do Pará?`;
        alerts = geo < 24
          ? ["● Campo magnético baixo devido à atuação da AMAS: exatidão do GPS pode sofrer pequenas oscilações.", "● Radiação cósmica ligeiramente penetrante nas altitudes mais elevadas do norte."]
          : ["● Escudo magnético local operando em limites normativos e estáveis de proteção."];
      } else if (mType === "air_quality") {
        physicsStr = `### Modo de Simulação Física Local Ativado\n\nA pressão atmosférica medida está em **${press.toFixed(1)} hPa** com umidade de **${hum}%**. O vento age como um ventilador espalhando a fumaça de indústrias e a poeira. Se a pressão subir e o vento parar, o ar quente cria uma 'tampa invisível' sobre a cidade fazendo com que a poluição se misture à umidade e fique presa colada ao nível do solo.`;
        envStr = `Para garantir que os moradores respirem um ar de boa qualidade, técnicos ambientais monitoram calmaria barométrica aguda. Dias abafados e sem vento exigem que frentes fabris limitem emissões para preservar o bem-estar e a saúde respiratória de Paragominas.`;
        question = `Por que a formação de uma 'tampa de ar quente invisível' em dias abafados sem vento prejudica a dispersão de gases e poeira em áreas industriais de Paragominas?`;
        alerts = press > 1014 && hum > 80
          ? ["● Alerta de dispersão fraca de gases: potencial acúmulo de poeira e fumaça perto do chão.", "● Alta umidade facilitando a condensação ácida sobre aerossóis suspensos."]
          : ["● Condições atmosféricas adequadas para dispersão limpa de poluentes e poeira urbana."];
      } else if (mType === "agriculture") {
        physicsStr = `### Modo de Simulação Física Local Ativado\n\nIdentificamos temperatura de **${tempC.toFixed(1)} °C** e umidade de **${hum}%** nas lavouras e reflorestamentos de Paragominas. As folhas das plantas funcionam como pequenas bombas que sugam água do solo e a expelem no ar de volta; esse processo de transpiração verde é a **evapotranspiração**. Se o ar estiver abafado e úmido demais, as plantas não conseguem 'suar' e se refrescar corretamente.`;
        envStr = `O monitoramento desse suor das plantas auxilia produtores a programarem a quantidade exata de água descartada por aspersores. Isso economiza água nos rios regionais e evita o excesso de umidade que atrai fungos perigosos às folhas das mudas florestais da bacia amazônica.`;
        question = `Por que manter o controle da umidade e do resfriamento das folhas das plantas (evapotranspiração) é tão importante para manter as plantações de Paragominas saudáveis?`;
        alerts = tempC > 31
          ? ["● Calor excessivo acelerando evaporação do solo: atenção para irrigação compensatória.", "● Umidade elevada reduzindo transpiração foliar; risco de crescimento de fungos."]
          : ["● Equilíbrio hídrico ideal para o crescimento de silvicultura de eucalipto e mudas nativas."];
      } else {
        physicsStr = `### Modo de Simulação Física Local Ativado\n\nNa floresta equatorial de Paragominas, todas as forças agem em união! O calor térmico solar de **${tempC.toFixed(1)} °C** juntamente com a umidade de **${hum}%** dão partida no motor de chuva da Amazônia. Ao mesmo tempo, o escudo protetor magnético de **${geo.toFixed(1)} µT** isola todo esse bioma contra a interferência ionizante das tempestades cósmicas do espaço solar externo.`;
        envStr = `Gerenciar dados geo-ambientais em tempo real permite visualizar o ecossistema municipal por completo. Integrar a umidade terrestre com as constantes físicas garante previsões agrícolas sustentáveis, conservação ambiental contínua de mananciais e estabilização de microclimas locais em Paragominas.`;
        question = `Por que o calor da floresta, as correntes de umidade do ar e o escudo magnético invisível da Terra trabalham juntos de forma coordenada no ecossistema paraense?`;
        alerts = [
          "● Análise multifísica em tempo real totalmente operacional.",
          "● Monitorando equilíbrio local de calor, blindagem do solo e correntes de umidade."
        ];
      }
    } else {
      // University (Física Aplicada / Engenharia)
      if (mType === "climatic") {
        physicsStr = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\nSob a perspectiva da termodinâmica de fluidos atmosféricos aplicada à Amazônia Oriental, a temperatura medida de $T = ${tempC.toFixed(1)}^\\circ\\text{C}$ (${tempK.toFixed(1)}\\,\\text{K}$) e umidade relativa de $U = ${hum}\\%$ determinam taxas elevadas de fluxo macroscópico de calor latente. Com pressão de $P = ${press.toFixed(1)}\\,\\text{hPa}$ ($P_{SI} = ${(press * 100).toFixed(0)}\\,\\text{Pa}$), a densidade estimada do ar úmido é de $\\rho \\approx ${density}\\,\\text{kg/m}^3$. O ponto de orvalho de $T_d = ${dp}^\\circ\\text{C}$ indica o limiar térmico onde ocorre condensação espontânea ao redor de aerossóis.`;
        envStr = `Para os planejadores e gestores ambientais de Paragominas, estes gradientes governam o desenho urbano territorial. O alto índice higrométrico de ${hum}\\%$ acoplado à temperatura impõe desafios de drenagem pluvial urbana, já que precipitações convectivas agudas geram picos rápidos de escoamento superficial.`;
        question = `Considerando a temperatura ambiente de ${tempC.toFixed(1)} °C e o ponto de orvalho de ${dp} °C sob a densidade do ar úmido de ${density} kg/m³, avalie cientificamente a liberação de energia por entalpia latente de condensação.`;
        alerts = tempC > 31
          ? ["● Gradientes de pressão barométrica instáveis sugerindo ascensão convectiva aguda.", "● Risco acrescido de micro-inundações devido à alta saturação termodinâmica do ar local."]
          : ["● Sistema microclimático operando dentro da variabilidade esperada do clima equatorial."];
      } else if (mType === "geomagnetic") {
        physicsStr = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\nNa física planetária, o campo magnético de $B = ${geo.toFixed(1)}\\,\\mu\\text{T}$ ($B_{SI} = ${bT.toExponential(3)}\\,\\text{T}$) reflete a eficácia da magnetosfera terrestre local contra o vento solar carregado. Partículas ionizadas incidentes experimentam a força defletora clássica de Lorentz: $\\mathbf{F} = q(\\mathbf{v} \\times \\mathbf{B})$.`;
        envStr = `Os engenheiros ambientais monitoram perturbações magnéticas para garantir a acurácia de geotecnologias aplicadas na Amazônia. Quedas drásticas no campo reduzem a precisão tridimensional de receptores GNSS de alta precisão usados em mapeamento remoto.`;
        question = `Explique como a Anomalia Magnética do Atlântico Sul (AMAS) — que rebaixa a intensidade de proteção a cerca de ${geo.toFixed(1)} μT sobre o Pará — pode perturbar sistemas de sensoriamento dinâmico.`;
        alerts = geo < 24
          ? ["● Redução severa da indução de proteção na AMAS: maior incidência de cintilação de ionosfera.", "● Potencial descalibração tridimensional em receptores GNSS e de sensoriamento de alta precisão."]
          : ["● Vetor geomagnético estável, assegurando correto funcionamento eletromagnético de sensores."];
      } else if (mType === "air_quality") {
        physicsStr = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\nNo transporte de efluentes atmosféricos gasosos, a estabilidade barométrica atual de $P = ${press.toFixed(1)}\\,\\text{hPa}$ rege a difusividade turbulenta vertical. A dispersão poluidora baseia-se na equação diferencial de pluma gaussiana clássica com desvios padrão espaciais $\\sigma_y$ e $\\sigma_z$:
$$C(x,y,z) = \\frac{Q}{2\\pi u \\sigma_y \\sigma_z} \\exp\\left( -\\frac{y^2}{2\\sigma_y^2} \\right)$$`;
        envStr = `De acordo com as resoluções vigentes do CONAMA (Conselho Nacional do Meio Ambiente), o monitoramento desses índices barométricos orienta o controle operacional de indústrias e do tráfego rodoviário.`;
        question = `Descreva sob a perspectiva matemática como a ausência de correntes convectivas propicia episódios de inversão térmica sob pressão de ${press.toFixed(1)} hPa.`;
        alerts = press > 1014 && hum > 80
          ? ["● Estabilidade de Pasquill classe F (Estável) reduzindo difusão de material particulado.", "● Formação de névoa ácida residual devido ao acoplamento de aerossóis e alta umidade."]
          : ["● Cisalhamento mecânico do vento favorável para advecção e dispersão horizontal de frações de gases."];
      } else if (mType === "agriculture") {
        physicsStr = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\nModelagem micrometeorológica do balanço hídrico na cobertura vegetal equatorial baseia-se na equação clássica de **Penman-Monteith** para fluxos de calor latente associados à evapotranspiração potencial ($ET_0$):
$$ET_0 = \\frac{0.408 \\Delta (R_n - G) + \\gamma \\frac{900}{T + 273} u_2 (e_s - e_a)}{\\Delta + \\gamma (1 + 0.34 u_2)}$$
O gradiente estomático é regulado pela temperatura de $T = ${tempC.toFixed(1)}^\\circ\\text{C}$ e umidade de $U = ${hum}\\%$, determinando a taxa de transpiração real face à barreira gasosa ambiental de $P = ${press.toFixed(1)}\\,\\text{hPa}$.`;
        envStr = `No planejamento de silvicultura comercial (ex: eucalipto) e plantações agrícolas de Paragominas, o acoplamento foliar dita a produtividade. Sob alta saturação higrométrica, a baixa no gradiente de pressão de vapor (VPD) reduz a sucção xilemática, restringindo a absorção mineral ativa e demandando monitoramento microbiológico detalhado das espécies vegetais cultivadas.`;
        question = `Com base na formulação matemática de Penman-Monteith, analise como o déficit de pressão de vapor (VPD) em Paragominas reage às mudanças de temperatura (${tempC.toFixed(1)} °C) e umidade (${hum}%), regulando o transporte de biomassa vegetal.`;
        alerts = tempC > 30
          ? ["● Elevação rápida de ET0 estimulando estresse hídrico no solo barométrico local.", "● Baixa taxa de VPD inibindo o fluxo transpiratório e a absorção de nutrientes via xilema."]
          : ["● Parâmetros higrométricos propícios para o desenvolvimento equilibrado de cultivos e silviculturas tropicais."];
      } else {
        physicsStr = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\nA integração biogeoquímica descreve o acoplamento contínuo entre troposfera ($T = ${tempC.toFixed(1)}^\\circ\\text{C}$ e $P = ${press.toFixed(1)}\\,\\text{hPa}$) e os ecossistemas municipais protegidos pela barreira magnética regional de $B = ${geo.toFixed(1)}\\,\\mu\\text{T}$. A entalpia transposta pela umidade de $U = ${hum}\\%$ regula as trocas energéticas macroscópicas florestais da Amazônia Oriental.`;
        envStr = `Unificar variáveis locais permite refinar dados georreferenciados para controle florestal da Amazônia. Esse monitoramento contínuo suporta previsões meteorológicas rigorosas e otimiza a preservação de igarapés, florestas de segunda geração e agricultura de alto rendimento.`;
        question = `Em termos de mecânica de fluidos geofísica, avalie como o acoplamento higrotérmico da de Paragominas ($T_d = ${dp} °C$) interage ciclicamente com o fluxo fotossintético do bioma amazônico.`;
        alerts = [
          "● Calibração multifísica do laboratório estabilizada e operando no SI.",
          "● Avaliação microclimática inter-relacionando termo-higrometria e geotecnia magnética."
        ];
      }
    }

    const localRisk = Math.min(
      100,
      Math.max(
        5,
        Math.round(
          (hum > 80 ? (hum - 80) * 3 : 0) +
          (tempC > 30 ? (tempC - 30) * 4 : 0) +
          (geo < 25 || geo > 100 ? 25 : 0) +
          (press < 1010 ? (1013 - press) * 4 : 0)
        )
      )
    );

    const calcRisk = scenarioName === 'Radiação Solar Extrema' ? 90 : localRisk;

    return {
      physicsAnalysis: physicsStr,
      environmentalConnection: envStr,
      riskIndex: calcRisk,
      classification: calcRisk > 75 
        ? (geo < 24 ? "Colapso Magnético (AMAS)" : "Instabilidade Extrema") 
        : calcRisk > 50 
        ? (tempC > 32 ? "Emergência Térmica" : "Alerta Climático") 
        : calcRisk > 30 
        ? "Amostragem Estável em Observação" 
        : "Risco Mínimo",
      summaryTable: {
        tMax: `${tempC.toFixed(1)}°C / ${tempK.toFixed(1)}K`,
        pAtm: `${press.toFixed(1)} hPa / ${(press * 100).toFixed(0)} Pa`,
        hRel: `${hum}%`,
        bField: `${geo.toFixed(1)} μT / ${bT.toExponential(3)} T`,
        climateIndex: `${(tempC * (hum / 100)).toFixed(1)} kW`,
        environmentalRisk: calcRisk > 75 ? "Elevado: Alerta Crítico" : calcRisk > 50 ? "Moderado: Atenção" : "Normal / Tolerável",
        relatedApplication: mType === "climatic" ? "Microdrenagem Urbana" : mType === "geomagnetic" ? "GNSS Sensoriamento" : mType === "air_quality" ? "Filtros Industriais" : mType === "agriculture" ? "Manejo Florestal e Irrigação" : "Pesquisa Integrada"
      },
      alerts: alerts.length > 0 ? alerts : [
        "● Modo de Simulação Física Local Ativado",
        "Monitoramento local operacional"
      ],
      professorQuestion: isProf ? question : "Reflita sobre como as leis universais de conservação da massa e da energia se expressam neste cenário meteorológico paraense.",
      optionAEffect: isBasic
        ? "Se a temperatura do planeta subir mais 2 °C, as plantas vão perder mais água e o ar quente do solo vai subir muito rápido, o que pode causar ventanias fortes de tarde."
        : "O aumento térmico extremo eleva a energia entálpica limite da baixa troposfera, gerando convecção rápida e turbulência intensa das massas de ar amazônicas.",
      optionBEffect: isBasic
        ? "Uma forte explosão magnética do Sol vai bagunçar nosso escudo protetor, criando faíscas invisíveis e perigosas de eletricidade e deixando aparelhos elétricos falhando."
        : "A compressão contínua da magnetosfera sob vento solar extremo induz correntes elétricas parasitas de alta amplitude na rede de distribuição e dutos de Paragominas.",
      optionCEffect: isBasic
        ? "O ar aquecido pelo Sol sobe rápido e leva consigo qualquer fumaça ou poeira da cidade, espalhando e limpando o ar de Paragominas com maior velocidade."
        : "Uma nuvem de poluentes sob aquecimento sol-atmosférico acelerado sofreria rápida ascensão turbulenta, expandindo-se sob taxas governadas pelo cisalhamento térmico."
    };
  };

  // Simulate API command triggering
  const runSimulation = async (
    overrideParams?: Partial<Omit<SimulationParams, 'id' | 'timestamp'>>, 
    scenarioLabel?: string
  ) => {
    isHistoryLoadingRef.current = true;
    setIsLoading(true);
    setErrorMsg(null);
    setProfessorFeedback(null);
    setStudentAnswer('');
 
    // Values to submit
    const finalTemp = overrideParams?.temperature !== undefined ? overrideParams.temperature : temperature;
    const finalTempUnit = overrideParams?.tempUnit || tempUnit;
    const finalPressure = overrideParams?.pressure !== undefined ? overrideParams.pressure : pressure;
    const finalHumidity = overrideParams?.humidity !== undefined ? overrideParams.humidity : humidity;
    const finalGeo = overrideParams?.geomagneticField !== undefined ? overrideParams.geomagneticField : geomagneticField;
    const finalType = overrideParams?.monitoringType || monitoringType;
    const finalLevel = overrideParams?.explanationLevel || explanationLevel;
    const finalProf = overrideParams?.isProfessorMode !== undefined ? overrideParams.isProfessorMode : isProfessorMode;
 
    const actionText = scenarioLabel ? `Cenário: [${scenarioLabel}]` : "Amostragem manual";
    setActiveScenario(scenarioLabel || '');
    pushLog('api', `Iniciando diagnóstico físico (${actionText})...`);
    
    // Set form parameters in sync with re-simulation trigger for options
    if (overrideParams) {
      if (overrideParams.temperature !== undefined) setTemperature(overrideParams.temperature);
      if (overrideParams.tempUnit !== undefined) setTempUnit(overrideParams.tempUnit);
      if (overrideParams.pressure !== undefined) setPressure(overrideParams.pressure);
      if (overrideParams.humidity !== undefined) setHumidity(overrideParams.humidity);
      if (overrideParams.geomagneticField !== undefined) setGeomagneticField(overrideParams.geomagneticField);
      if (overrideParams.monitoringType !== undefined) setMonitoringType(overrideParams.monitoringType);
      if (overrideParams.explanationLevel !== undefined) setExplanationLevel(overrideParams.explanationLevel);
      if (overrideParams.isProfessorMode !== undefined) setIsProfessorMode(overrideParams.isProfessorMode);
    }
 
    try {
      const response = await fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temperature: finalTemp,
          tempUnit: finalTempUnit,
          pressure: finalPressure,
          pressUnit: 'hPa',
          humidity: finalHumidity,
          geomagneticField: finalGeo,
          monitoringType: finalType,
          explanationLevel: finalLevel,
          isProfessorMode: finalProf,
          customPrompt: customPrompt || undefined,
          gameAction: scenarioLabel || undefined
        })
      });
 
      const resData = await response.json();
 
      if (!response.ok || resData.error) {
        if (resData.type === "physical_inconsistency") {
          throw new Error(`PHYSICAL_ERR:${resData.message}`);
        }
        throw new Error(resData.message || "Erro de simulação");
      }
 
      const simResult: SimulationResult = resData.data;
      setConversions(resData.conversions);
      setActiveResult(simResult);
 
      const simId = `SIM-${Math.floor(1000 + Math.random() * 9000)}`;
      const newHistoryEntry: SimulationHistoryEntry = {
        id: simId,
        timestamp: new Date().toLocaleTimeString('pt-BR'),
        params: {
          id: simId,
          timestamp: new Date().toISOString(),
          temperature: finalTemp,
          tempUnit: finalTempUnit,
          pressure: finalPressure,
          pressUnit: 'hPa',
          humidity: finalHumidity,
          geomagneticField: finalGeo,
          monitoringType: finalType,
          explanationLevel: finalLevel,
          isProfessorMode: finalProf
        },
        result: simResult
      };
 
      const updatedHistory = [newHistoryEntry, ...history];
      saveHistoryToStorage(updatedHistory);
      setSelectedHistoryId(simId);
      
      pushLog('info', `Simulação ${simId} concluída. Risco: ${simResult.riskIndex}%. Nível: ${finalLevel}`);
      pushLog('info', `Conversão Temperatura: ${resData.conversions.temp.statement}`);
      pushLog('info', `Conversão Pressão: ${resData.conversions.press.statement}`);
      pushLog('info', `Conversão Geomagnética: ${resData.conversions.mag.statement}`);
      
      setCustomPrompt(''); // clear input on success
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.startsWith("PHYSICAL_ERR:")) {
        setErrorMsg(err.message.replace("PHYSICAL_ERR:", ""));
      } else {
        // Fallback simulation client side! Generate local fallback simulation
        setErrorMsg("SIMULACAO_LOCAL_FALLBACK");
        try {
          const clientFallback = getClientFallbackSimulation(
            finalTemp,
            finalTempUnit,
            finalPressure,
            finalHumidity,
            finalGeo,
            finalType,
            finalLevel,
            finalProf,
            customPrompt || undefined,
            scenarioLabel || undefined
          );
          setActiveResult(clientFallback);
          
          const simId = `SIM-${Math.floor(1000 + Math.random() * 9000)}`;
          const newHistoryEntry: SimulationHistoryEntry = {
            id: simId,
            timestamp: new Date().toLocaleTimeString('pt-BR'),
            params: {
              id: simId,
              timestamp: new Date().toISOString(),
              temperature: finalTemp,
              tempUnit: finalTempUnit,
              pressure: finalPressure,
              pressUnit: 'hPa',
              humidity: finalHumidity,
              geomagneticField: finalGeo,
              monitoringType: finalType,
              explanationLevel: finalLevel,
              isProfessorMode: finalProf
            },
            result: clientFallback
          };
          const updatedHistory = [newHistoryEntry, ...history];
          saveHistoryToStorage(updatedHistory);
          setSelectedHistoryId(simId);
        } catch (fallbackErr) {
          console.error("Local fallback generation error", fallbackErr);
        }
      }
      pushLog('info', 'Modo de Simulação Física Local Ativado.');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isHistoryLoadingRef.current = false;
      }, 150);
    }
  };

  // Verify answer to Professor Question
  const verifyProfessorAnswer = async () => {
    if (!studentAnswer.trim() || !activeResult?.professorQuestion) return;
    setIsEvaluatingPost(true);
    pushLog('api', "Submetendo resposta ao crivo da banca acadêmica...");

    try {
      const response = await fetch('/api/professor/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: activeResult.professorQuestion,
          answer: studentAnswer,
          temperature,
          tempUnit,
          pressure,
          humidity,
          geomagneticField,
          monitoringType,
          explanationLevel
        })
      });

      const resData = await response.json();
      if (!response.ok || resData.error) {
        throw new Error(resData.message || "Erro ao verificar resposta.");
      }

      setProfessorFeedback(resData);
      if (resData.isCorrect) {
        pushLog('info', "BANCA PARÁ: Resposta aprovada! Conceito excelente.");
      } else {
        pushLog('warning', "BANCA PARÁ: Críticas apontadas nas premissas físicas do aluno.");
      }
    } catch (err: any) {
      pushLog('error', `Falha na avaliação: ${err.message}`);
    } finally {
      setIsEvaluatingPost(false);
    }
  };

  // Safe manual load from history clicked
  const loadHistoryItem = (entry: SimulationHistoryEntry) => {
    isHistoryLoadingRef.current = true;
    setTemperature(entry.params.temperature);
    setTempUnit(entry.params.tempUnit);
    setPressure(entry.params.pressure);
    setHumidity(entry.params.humidity);
    setGeomagneticField(entry.params.geomagneticField);
    setMonitoringType(entry.params.monitoringType);
    setExplanationLevel(entry.params.explanationLevel);
    setIsProfessorMode(entry.params.isProfessorMode);
    
    setActiveResult(entry.result);
    setActiveScenario('');
    setSelectedHistoryId(entry.id);
    setProfessorFeedback(null);
    setStudentAnswer('');
    pushLog('info', `Carregado relatório histórico: ${entry.id}`);
    
    setTimeout(() => {
      isHistoryLoadingRef.current = false;
    }, 150);
  };

  // Reset entire laboratory state
  const resetToStandard = () => {
    isHistoryLoadingRef.current = true;
    setTemperature(28.5);
    setTempUnit('C');
    setPressure(1013.2);
    setHumidity(82);
    setGeomagneticField(24.8);
    setMonitoringType('integrated');
    setExplanationLevel('university');
    setIsProfessorMode(true);
    // Since we are resetting, let's also trigger a fresh default local calculation on next tick
    const defaultClient = getClientFallbackSimulation(
      28.5,
      'C',
      1013.2,
      82,
      24.8,
      'integrated',
      'university',
      true
    );
    setActiveResult(defaultClient);
    setActiveScenario('');
    setConversions(null);
    setErrorMsg(null);
    setStudentAnswer('');
    setProfessorFeedback(null);
    setSelectedHistoryId(null);
    setLogs([]);
    pushLog('info', 'Calibração restaurada para parâmetros padrão territoriais de Paragominas-PA.');
    
    setTimeout(() => {
      isHistoryLoadingRef.current = false;
    }, 150);
  };

  // Render Risk Color Indicator
  const getRiskColor = (risk: number) => {
    if (risk < 30) return 'text-emerald-600 bg-emerald-100 border-emerald-200';
    if (risk < 65) return 'text-amber-600 bg-amber-100 border-amber-200';
    return 'text-red-600 bg-red-100 border-red-200';
  };

  const getRiskProgressBackground = (risk: number) => {
    if (risk < 30) return 'bg-emerald-500';
    if (risk < 65) return 'bg-amber-500';
    return 'bg-red-500';
  };

  return (
    <div id="geoclima-app-root" className="bg-slate-50 text-slate-900 font-sans min-h-screen flex flex-col select-none">
      
      {/* Upper Header: Territorial Station Branding */}
      <header id="app-header" className="bg-[#0F1B2D] text-white px-6 py-3.5 flex justify-between items-center border-b-4 border-emerald-500 shrink-0 select-text sticky top-0 z-[1001] shadow-md">
        <div className="flex items-center gap-4">
          <div className="bg-emerald-500 p-2 rounded shadow-inner">
            <Compass className="w-6 h-6 text-slate-900 animate-spin-slow" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight uppercase flex items-center gap-1.5 leading-none">
              GEOCLIMA AMBIENTE <span className="bg-emerald-500 text-slate-950 font-bold px-1.5 py-0.5 rounded text-[10px] uppercase font-mono">PARAGOMINAS – PA</span>
            </h1>
            <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-1">
              ESTAÇÃO DE MONITORAMENTO GEOMAGNÉTICO E AMBIENTAL
            </p>
          </div>
        </div>
        <div className="text-right text-xs shrink-0 font-mono hidden md:block">
          <p className="text-slate-200">{systemTime}</p>
          <p className="text-emerald-400 font-bold text-[10px] uppercase tracking-wide mt-1 animate-pulse">
            STATUS: ESTAÇÃO TERRITORIAL OPERACIONAL
          </p>
        </div>
      </header>

      {/* Main Core Layout area */}
      <main className="flex-1 flex flex-col lg:flex-row gap-4 p-4 bg-slate-100">
        
        {/* Left Side: Input Form & Local History */}
        <aside className="w-full lg:w-80 flex flex-col gap-4 shrink-0 lg:sticky lg:top-[110px] lg:max-h-[calc(100vh-130px)] overflow-y-auto">
          
          {/* Inputs Section */}
          <section id="inputs-card" className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex-1">
            <h2 className="text-xs font-bold text-[#0F1B2D] uppercase tracking-wider mb-3.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse" />
                Amostragem Ambiental
              </span>
              <button 
                type="button" 
                onClick={resetToStandard}
                className="text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold uppercase flex items-center gap-0.5"
                title="Resetar parâmetros para a média original de Paragominas"
              >
                <RefreshCw className="w-3" /> Reset
              </button>
            </h2>

            <div className="space-y-3.5">
              
              {/* Temperature */}
              <div>
                <label className="text-[10px] font-bold text-[#0F1B2D] uppercase tracking-wider block mb-1">
                  Temperatura Atmosférica
                </label>
                <div className="flex gap-2">
                  <input 
                    type="number" 
                    step="0.1"
                    value={temperature} 
                    onChange={(e) => { setTemperature(parseFloat(e.target.value) || 0); setActiveScenario(''); }}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-sm font-mono text-black focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                    placeholder="28.5"
                  />
                  <div className="flex bg-slate-100 p-0.5 rounded border border-slate-200 text-[10px] font-mono">
                    <button 
                      type="button"
                      onClick={() => {
                        if (tempUnit === 'K') {
                          setTempUnit('C');
                          setTemperature(parseFloat((temperature - 273.15).toFixed(1)));
                          setActiveScenario('');
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded ${tempUnit === 'C' ? 'bg-white text-emerald-600 font-bold shadow-sm' : 'text-slate-500'}`}
                    >
                      °C
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (tempUnit === 'C') {
                          setTempUnit('K');
                          setTemperature(parseFloat((temperature + 273.15).toFixed(1)));
                          setActiveScenario('');
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded ${tempUnit === 'K' ? 'bg-white text-emerald-600 font-bold shadow-sm' : 'text-slate-500'}`}
                    >
                      K
                    </button>
                  </div>
                </div>
              </div>

              {/* Pressure input */}
              <div>
                <label className="text-[10px] font-bold text-[#0F1B2D] uppercase block mb-1">
                  Pressão Atmosférica (hPa)
                </label>
                <input 
                  type="number" 
                  step="0.1"
                  value={pressure} 
                  onChange={(e) => { setPressure(parseFloat(e.target.value) || 0); setActiveScenario(''); }}
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-sm font-mono text-black focus:ring-1 focus:ring-emerald-500 outline-none"
                  placeholder="1013.2"
                />
              </div>

              {/* Humidity slider */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-[#0F1B2D] uppercase animate-pulse-slow">
                    Umidade Relativa (%)
                  </label>
                  <span className="text-[11px] font-mono font-bold text-emerald-600 bg-emerald-50 px-1 rounded">
                    {humidity}%
                  </span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100"
                  value={humidity} 
                  onChange={(e) => { setHumidity(parseInt(e.target.value)); setActiveScenario(''); }}
                  className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500" 
                />
              </div>

              {/* Geomagnetic field */}
              <div>
                <label className="text-[10px] font-bold text-[#0F1B2D] uppercase tracking-widest block mb-1">
                  {parseScientificResponse("Campo Geomagnético ($B_\\oplus$, $\\mu\\text{T}$)")}
                </label>
                <input 
                  type="number" 
                  step="0.1"
                  value={geomagneticField} 
                  onChange={(e) => { setGeomagneticField(parseFloat(e.target.value) || 0); setActiveScenario(''); }}
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-sm font-mono text-black focus:ring-1 focus:ring-emerald-500 outline-none"
                  placeholder="24.8"
                />
                {/* AMAS reference button */}
                <div className="flex gap-1.5 mt-1.5">
                  <button 
                    type="button" 
                    onClick={() => { setGeomagneticField(23.5); pushLog('info', 'Calibrado para faixa extrema de Anomalia Magnética do Atlântico Sul (AMAS)'); }}
                    className="text-[9px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-0.5 rounded border border-slate-200 text-left w-full transition-colors truncate"
                  >
                    ● AMAS: 23.5 μT
                  </button>
                  <button 
                    type="button" 
                    onClick={() => { setGeomagneticField(45.0); pushLog('info', 'Calibrado para média geomagnética padrão terrestre'); }}
                    className="text-[9px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-0.5 rounded border border-slate-200 text-left w-full transition-colors truncate"
                  >
                    ● Padrão: 45.0 μT
                  </button>
                </div>
              </div>

              {/* Monitoring Type and Explanation Level selector */}
              <div>
                <label className="text-[10px] font-bold text-[#0F1B2D] uppercase block mb-1">
                  Setor Analítico
                </label>
                <select 
                  value={monitoringType}
                  onChange={(e) => setMonitoringType(e.target.value as MonitoringType)}
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-black font-medium outline-none"
                >
                  <option value="climatic">Monitoramento Climático (Térmico)</option>
                  <option value="geomagnetic">Monitoramento Geomagnético (Escudo)</option>
                  <option value="air_quality">Controle de Qualidade do Ar</option>
                  <option value="agriculture">Agricultura & Microclima</option>
                  <option value="integrated">Análise Ambiental Integrada</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-[#0F1B2D] uppercase block mb-1">
                  Nível Pedagógico
                </label>
                <select 
                  value={explanationLevel}
                  onChange={(e) => setExplanationLevel(e.target.value as ExplanationLevel)}
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs outline-none font-medium text-black"
                >
                  <option value="basic">Básico (Visual & Analogias)</option>
                  <option value="university">Universitário (Física Aplicada)</option>
                </select>
              </div>



              {/* Execute Simulation */}
              <button
                type="button"
                onClick={() => runSimulation()}
                disabled={isLoading}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-900 font-bold py-2 rounded text-xs uppercase tracking-wider transition-colors shadow-sm cursor-pointer disabled:opacity-50 mt-2"
              >
                {isLoading ? 'Simulando...' : 'Simular Parâmetros'}
              </button>

            </div>
          </section>

        </aside>

        {/* Center/Main Area: Dashboard key analytics and reports */}
        <div className="flex-1 flex flex-col gap-4">
          
          {/* Top Real-time Mathematical Estimations */}
          <section id="top-metrics" className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-none">
            
            {/* Dew Point Card */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm transition-all hover:shadow-md flex flex-col justify-between min-h-[125px]">
              <div>
                <h3 className="text-[10px] text-[#0F1B2D] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-cyan-500" /> Ponto de Orvalho
                </h3>
                <p className="text-lg font-mono text-cyan-600 font-extrabold">{localDewPoint.toFixed(1)}°C</p>
                <p className="text-[9.5px] text-slate-500 leading-tight font-medium mt-1">
                  • {dewPointInterpretation}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[9px] text-slate-400 font-mono">Status</span>
                {renderStatusBand(dewPointStatus)}
              </div>
            </div>

            {/* Magnetic Flux Card - Highlighted Special Theme */}
            <div className="relative bg-white p-3.5 rounded-xl border-l-4 border-l-emerald-500 border-y border-r border-[#10b981]/30 bg-emerald-50/5 shadow-inner transition-all hover:shadow-md flex flex-col justify-between min-h-[125px]">
              <div>
                <h3 className="text-[10px] text-[#0F1B2D] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" /> Fluxo Magnético
                </h3>
                <p className="text-lg font-mono text-emerald-600 font-extrabold">{localFluxmWb.toFixed(3)} mWb</p>
                <p className="text-[9.5px] text-slate-500 leading-tight font-medium mt-1">
                  • {magneticFluxInterpretation}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[9px] text-emerald-600/80 font-mono font-bold">Seminário</span>
                {renderStatusBand(magneticFluxStatus)}
              </div>
            </div>

            {/* Atmospheric Stability Card */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm transition-all hover:shadow-md border-l-4 border-l-amber-500 flex flex-col justify-between min-h-[125px]">
              <div>
                <h3 className="text-[10px] text-[#0F1B2D] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-amber-500" /> Estabilidade Atmosférica
                </h3>
                <p className="text-sm font-sans text-amber-600 font-black truncate leading-tight mt-1" title={localStability}>
                  {localStability}
                </p>
                <p className="text-[9.5px] text-slate-500 leading-tight font-medium mt-1">
                  • {stabilityInterpretation}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[9px] text-slate-400 font-mono">Diferencial</span>
                {renderStatusBand(stabilityStatus)}
              </div>
            </div>

            {/* Flood Risk Card */}
            <div className={`bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm transition-all hover:shadow-md flex flex-col justify-between min-h-[125px] ${localRiskIndex > 60 ? 'border-l-4 border-l-red-500' : 'border-l-4 border-l-emerald-500'}`}>
              <div>
                <h3 className="text-[10px] text-[#0F1B2D] uppercase font-bold tracking-wider mb-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" /> {activeScenario === "Radiação Solar Extrema" ? "Risco Ambiental" : "Risco de Inundação"}
                </h3>
                <p className="text-lg font-mono text-slate-700 font-extrabold">
                  {activeScenario === "Radiação Solar Extrema" ? "Elevado" : (localRiskIndex > 60 ? 'Alto' : 'Baixo')} <span className="text-xs font-normal text-slate-500">({localRiskIndex}%)</span>
                </p>
                <p className="text-[9.5px] text-slate-500 leading-tight font-medium mt-1">
                  • {floodRiskInterpretation}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[9px] text-slate-400 font-mono">Convolução</span>
                {renderStatusBand(floodRiskStatus)}
              </div>
            </div>

          </section>

          {/* Environmental Physics Tutor Output */}
          <section id="results-card" className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col min-h-[350px]">
            
            {/* Simulation Header */}
            <div className="p-4 border-b border-slate-100 flex justify-between items-center flex-none bg-slate-50/50 rounded-t-xl">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-500 animate-pulse" />
                <h3 className="font-extrabold text-[#0F1B2D] text-sm tracking-tight">
                  🌎 Diagnóstico GeoClima: Relatório Científico e Pedagógico
                </h3>
              </div>
              <div className="flex gap-2">
                {selectedHistoryId && (
                  <span className="px-2 py-0.5 bg-slate-900 text-slate-100 text-[10px] font-mono rounded select-text">
                    ID: #{selectedHistoryId}
                  </span>
                )}
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded uppercase tracking-wider">
                  NÍVEL {explanationLevel.toUpperCase()}
                </span>
              </div>
            </div>

            {/* Simulated Error Alert or Local Fallback Banner */}
            {(errorMsg === "SIMULACAO_LOCAL_FALLBACK" || (activeResult && activeResult.physicsAnalysis && activeResult.physicsAnalysis.includes("Modo de Simulação Física Local Ativado"))) ? (
              <div className="p-4 m-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs leading-relaxed shadow-sm font-sans flex-none">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                  <div>
                    <span className="font-bold block text-emerald-950 mb-0.5">Modo de Simulação Física Local Ativado</span>
                    <p className="text-emerald-800">O relatório foi gerado utilizando os modelos físicos locais do aplicativo.</p>
                  </div>
                </div>
              </div>
            ) : errorMsg ? (
              <div className="p-4 m-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs leading-relaxed shadow-sm flex-none">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                  <div>
                    <span className="font-semibold block mb-0.5">Alerta de Inconsistência Física</span>
                    {errorMsg}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Inner Dashboard Report */}
            <div className="p-5 space-y-5 select-text">
              {isLoading ? (
                <div className="h-full flex flex-col items-center justify-center py-16 text-slate-400">
                  <RefreshCw className="w-10 h-10 animate-spin text-emerald-500 mb-3" />
                  <p className="text-sm font-semibold">Integrando equações termodinâmicas e meteorológicas...</p>
                  <p className="text-xs text-slate-400 mt-1">Acessando os modelos de simulação territorial de Paragominas-PA</p>
                </div>
              ) : activeResult ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  key={`${temperature}-${pressure}-${humidity}-${geomagneticField}-${monitoringType}-${explanationLevel}`}
                  className="space-y-6"
                >
                  
                  {explanationLevel === 'basic' && (
                    <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl shadow-sm text-emerald-950 leading-relaxed font-sans flex flex-col gap-1.5 animate-fade-in">
                      <div className="flex items-center gap-2 text-emerald-800">
                        <span className="text-lg">📘</span>
                        <span className="font-extrabold text-xs tracking-wider uppercase text-emerald-800">MODO BÁSICO ATIVADO</span>
                      </div>
                      <p className="text-xs text-emerald-800 font-medium">
                        {monitoringType === 'climatic'
                          ? "Estamos observando a temperatura do ar e a umidade na nossa cidade de Paragominas, entendendo de forma simples como as chuvas se organizam."
                          : monitoringType === 'geomagnetic'
                          ? "Iremos explorar o escudo magnético invisível da Terra, que funciona como uma bolha protetora contra a radiação que vem do Sol."
                          : monitoringType === 'air_quality'
                          ? "Estamos acompanhando a qualidade do ar que as pessoas respiram em Paragominas, entendendo como o vento ajuda a dispersar impurezas."
                          : "Estamos analisando o conjunto completo das engrenagens da natureza em Paragominas, integrando o calor, a umidade e a blindagem magnética planetária."
                        }
                      </p>
                    </div>
                  )}

                  {/* Explicação física estruturada */}
                  <div className="bg-slate-50/80 p-4 border border-slate-200 rounded-xl">
                    <span className="text-xs text-[#0F1B2D] font-bold uppercase block mb-1.5 leading-none">
                      1. Fundamentos Físicos & Termodinâmica
                    </span>
                    <div className="prose prose-slate max-w-none text-[#000000]">
                      {parseScientificResponse(activeResult.physicsAnalysis)}
                    </div>
                  </div>

                  {/* Aplicação prática Engenharia Ambiental */}
                  <div className="bg-slate-50/80 p-4 border border-slate-200 rounded-xl">
                    <span className="text-xs text-[#0F1B2D] font-bold uppercase block mb-1.5 leading-none">
                      2. Aplicação na Engenharia Ambiental e Sanitária
                    </span>
                    <div className="prose prose-slate max-w-none text-[#000000]">
                      {parseScientificResponse(activeResult.environmentalConnection)}
                    </div>
                  </div>

                  {/* Alerts and warning panel */}
                  {activeResult.alerts && activeResult.alerts.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                      {activeResult.alerts.map((alert, idx) => (
                        <div key={idx} className="flex gap-2 p-2.5 rounded-lg text-xs bg-amber-50 text-amber-800 border border-amber-100">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                          <span>{alert}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Scientific visualizer and vector chart */}
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                    <span className="text-[10px] text-[#0F1B2D] font-bold uppercase block mb-3">
                      3. Simulação Visual de Vetores Planetários
                    </span>
                    <ClimateCharts 
                      temperature={temperature}
                      tempUnit={tempUnit}
                      pressure={pressure}
                      pressUnit="hPa"
                      humidity={humidity}
                      geomagneticField={geomagneticField}
                      riskIndex={activeResult.riskIndex}
                      classification={activeResult.classification}
                      explanationLevel={explanationLevel}
                    />
                  </div>

                  {/* Risk Bar and classification */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center bg-slate-50/80 rounded-xl border border-slate-200 p-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#0F1B2D] uppercase tracking-wider mb-2">
                        Grau de Risco Ambiental Calculado
                      </h4>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 bg-slate-200 h-2.5 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-500 ${getRiskProgressBackground(activeResult.riskIndex)}`}
                            style={{ width: `${activeResult.riskIndex}%` }}
                          />
                        </div>
                        <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${getRiskColor(activeResult.riskIndex)}`}>
                          {activeResult.riskIndex}%
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Valores estimados baseados nas trocas térmicas superficiais e blindagem contra radiação ionizante de partículas cósmicas.
                      </p>
                    </div>

                    <div className="bg-slate-900 text-white rounded-lg p-3 text-center">
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Classificação Sistêmica</span>
                      <span className="text-sm font-bold text-emerald-400 mt-1 block tracking-tight uppercase">
                        {activeResult.classification}
                      </span>
                    </div>
                  </div>

                  {/* Dynamic Environmental Impacts Section */}
                  {(() => {
                    const tempC = tempUnit === 'C' ? temperature : temperature - 273.15;
                    
                    // Row 1: Temperatura Elevada
                    let tempNivel = 'BAIXO';
                    let tempBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let tempDotColor = 'bg-emerald-500';
                    let tempDetalhe = 'Equilíbrio térmico favorável, baixo potencial de evapotranspiração crítica no solo.';
                    if (tempC > 34) {
                      tempNivel = 'ELEVADO';
                      tempBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      tempDotColor = 'bg-red-500';
                      tempDetalhe = 'Intensa evapotranspiração com alto estresse térmico para a biota urbana e recursos hídricos.';
                    } else if (tempC >= 26) {
                      tempNivel = 'MODERADO';
                      tempBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      tempDotColor = 'bg-amber-500';
                      tempDetalhe = 'Evaporação típica de clima tropical; estresse térmico regular ao meio-dia.';
                    }

                    // Row 2: Umidade Relativa Alta
                    let humNivel = 'BAIXO';
                    let humBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let humDotColor = 'bg-emerald-500';
                    let humDetalhe = 'Atmosfera com baixo teor de saturação de umidade, inibindo precipitações súbitas.';
                    if (humidity > 85) {
                      humNivel = 'ELEVADO';
                      humBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      humDotColor = 'bg-red-500';
                      humDetalhe = 'Altíssima saturação de vapor, propiciando formação imediata de tempestades de chuva convectiva.';
                    } else if (humidity >= 65) {
                      humNivel = 'MODERADO';
                      humBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      humDotColor = 'bg-amber-500';
                      humDetalhe = 'Taxas de umidade normais para o bioma amazônico; formação típica de nebulosidade isolada.';
                    }

                    // Row 3: Pressão Atmosférica Estável
                    let pressNivel = 'BAIXO';
                    let pressBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let pressDotColor = 'bg-emerald-500';
                    let pressDetalhe = 'Forte instabilidade ascendente promove excelente circulação e espalhamento rápido de efluentes atmosféricos.';
                    if (pressure >= 1014) {
                      pressNivel = 'ELEVADO';
                      pressBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      pressDotColor = 'bg-red-500';
                      pressDetalhe = 'Estabilidade grave aprisionando poluentes perto da superfície devido à subsidência barométrica.';
                    } else if (pressure >= 1010) {
                      pressNivel = 'MODERADO';
                      pressBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      pressDotColor = 'bg-amber-500';
                      pressDetalhe = 'Gradiente de pressão equilibrado, mantendo a dispersão usual de gases pelas brisas locais.';
                    }

                    // Row 4: Campo Geomagnético Reduzido
                    let geoNivel = 'BAIXO';
                    let geoBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let geoDotColor = 'bg-emerald-500';
                    let geoDetalhe = 'Excelente blindagem magnética local contra feixes de partículas ionizadas do espaço profundo.';
                    if (geomagneticField < 22) {
                      geoNivel = 'ELEVADO';
                      geoBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      geoDotColor = 'bg-red-500';
                      geoDetalhe = 'Fortes anomalias de atenuação do campo expõem o espaço local à influxão de partículas cósmicas.';
                    } else if (geomagneticField <= 28) {
                      geoNivel = 'MODERADO';
                      geoBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      geoDotColor = 'bg-amber-500';
                      geoDetalhe = 'Redução típica observável no escopo geográfico da AMAS (Anomalia do Atlântico Sul).';
                    }

                    // Row 5: Tempestade Solar
                    let stormNivel = 'BAIXO';
                    let stormBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let stormDotColor = 'bg-emerald-500';
                    let stormDetalhe = 'Vento solar quieto; total conformidade eletromagnética para sistemas geodésicos de Paragominas-PA.';
                    if (geomagneticField < 20 || geomagneticField > 35) {
                      stormNivel = 'ELEVADO';
                      stormBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      stormDotColor = 'bg-red-500';
                      stormDetalhe = 'Sério risco de ruído eletromagnético e cintilação de fase, inviabilizando leituras GNSS refinadas.';
                    } else if (geomagneticField <= 24.5) {
                      stormNivel = 'MODERADO';
                      stormBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      stormDotColor = 'bg-amber-500';
                      stormDetalhe = 'Instabilidades leves provocando pequenas variações de acoplamento ionosférico transitório.';
                    }

                    // Row 6: Dispersão de Gases
                    let dispNivel = 'BAIXO';
                    let dispBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    let dispDotColor = 'bg-emerald-500';
                    let dispDetalhe = 'Excelente circulação vertical ascendente de massas de ar dispersando efluentes rapidamente.';
                    if (pressure >= 1013.5 && humidity > 80) {
                      dispNivel = 'ELEVADO';
                      dispBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                      dispDotColor = 'bg-red-500';
                      dispDetalhe = 'Alta umidade e subsidência barométrica severa reduzem drasticamente a qualidade do ar nas vias.';
                    } else if (pressure >= 1010) {
                      dispNivel = 'MODERADO';
                      dispBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                      dispDotColor = 'bg-amber-500';
                      dispDetalhe = 'Nível aceitável de dispersão química horizontal em conformidade de amostragem CONAMA.';
                    }

                    const impactRows = activeScenario === 'Radiação Solar Extrema' ? [
                      { fenomeno: "Evaporação Superficial", efeitoBase: "Aumento da evaporação superficial", nivel: "ELEVADO", badgeClass: "bg-red-50 text-red-700 border-red-200", dotColor: "bg-red-500", detalheDinamico: "Atividade solar extrema agrava significativamente a evaporação e o estresse térmico em ecossistemas de Paragominas." },
                      { fenomeno: "Estresse Térmico", efeitoBase: "Maior estresse térmico em ecossistemas", nivel: "ELEVADO", badgeClass: "bg-red-50 text-red-700 border-red-200", dotColor: "bg-red-500", detalheDinamico: "Flutuações bruscas de microclimas impactam o dossel da vegetação equatorial amazônica." },
                      { fenomeno: "Balanço Energético", efeitoBase: "Alterações no balanço energético atmosférico", nivel: "ELEVADO", badgeClass: "bg-red-50 text-red-700 border-red-200", dotColor: "bg-red-500", detalheDinamico: "Radiação solar extrema altera a entalpia troposférica e deforma correntes convectivas locais." },
                      { fenomeno: "Redes e GNSS", efeitoBase: "Possíveis interferências em satélites e GPS", nivel: "MODERADO", badgeClass: "bg-amber-50 text-amber-700 border-amber-200", dotColor: "bg-amber-500", detalheDinamico: "Cintilação radioelétrica e perturbações na ionosfera prejudicam a precisão posicional de satélites." },
                      { fenomeno: "Atividade Geomagnética", efeitoBase: "Aumento da atividade geomagnética", nivel: "ELEVADO", badgeClass: "bg-red-50 text-red-700 border-red-200", dotColor: "bg-red-500", detalheDinamico: "Aceleração de ventos cósmicos tensiona a magnetosfera protetora da Terra." },
                      { fenomeno: "Correntes Induzidas", efeitoBase: "Maior ocorrência de correntes induzidas", nivel: "ELEVADO", badgeClass: "bg-red-50 text-red-700 border-red-200", dotColor: "bg-red-500", detalheDinamico: "Correntes espúrias induzidas por variações de fluxo e indução eletromagnética em metalurgia e redes." }
                    ] : [
                      { fenomeno: "Temperatura Elevada", efeitoBase: "Aumento da evaporação e do estresse térmico", nivel: tempNivel, badgeClass: tempBadgeClass, dotColor: tempDotColor, detalheDinamico: tempDetalhe },
                      { fenomeno: "Umidade Relativa Alta", efeitoBase: "Maior potencial de formação de nuvens e precipitação", nivel: humNivel, badgeClass: humBadgeClass, dotColor: humDotColor, detalheDinamico: humDetalhe },
                      { fenomeno: "Pressão Atmosférica Estável", efeitoBase: "Menor dispersão vertical de poluentes", nivel: pressNivel, badgeClass: pressBadgeClass, dotColor: pressDotColor, detalheDinamico: pressDetalhe },
                      { fenomeno: "Campo Geomagnético Reduzido", efeitoBase: "Maior sensibilidade a perturbações solares", nivel: geoNivel, badgeClass: geoBadgeClass, dotColor: geoDotColor, detalheDinamico: geoDetalhe },
                      { fenomeno: "Tempestade Solar", efeitoBase: "Possíveis interferências em GPS, satélites e comunicações", nivel: stormNivel, badgeClass: stormBadgeClass, dotColor: stormDotColor, detalheDinamico: stormDetalhe },
                      { fenomeno: "Dispersão de Gases", efeitoBase: "Alteração da qualidade do ar e impactos à saúde", nivel: dispNivel, badgeClass: dispBadgeClass, dotColor: dispDotColor, detalheDinamico: dispDetalhe }
                    ];

                    return (
                      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 overflow-hidden select-text font-sans">
                        <h3 className="text-sm font-bold text-[#0F1B2D] uppercase tracking-wider mb-2.5 flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 text-[#0F1B2D]" />
                          Impactos Ambientais Potenciais
                        </h3>
                        <p className="text-xs text-slate-500 mb-4 font-sans leading-relaxed">
                          Tradução dos limiares físicos calibrados acima para impactos ecológicos, de saneamento e planejamento urbano no território municipal de Paragominas.
                        </p>
                        
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left border-collapse select-text">
                            <thead className="bg-[#0F1B2D] text-white font-sans text-[10px] uppercase tracking-wider">
                              <tr>
                                <th className="p-3 border-r border-slate-700">Fenômeno</th>
                                <th className="p-3 border-r border-slate-700">Efeito Ambiental</th>
                                <th className="p-3">Nível de Impacto</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-sans text-slate-700">
                              {impactRows.map((row, idx) => (
                                <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3 font-semibold text-[#0F1B2D] max-w-[150px] break-words">
                                    <div className="flex items-center gap-2">
                                      <span className={`w-2 h-2 rounded-full ${row.dotColor}`} />
                                      <span>{row.fenomeno}</span>
                                    </div>
                                  </td>
                                  <td className="p-3 text-[#000000] leading-relaxed">
                                    <span className="font-semibold block text-slate-900 text-xs mb-0.5">{row.efeitoBase}</span>
                                    <span className="text-slate-600 text-[11px] block">{row.detalheDinamico}</span>
                                  </td>
                                  <td className="p-3 whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${row.badgeClass}`}>
                                      {row.nivel}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}

                </motion.div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16">
                  <Cpu className="w-12 h-12 text-slate-300 mb-3 animate-pulse" />
                  <p className="text-sm font-semibold">Simulador de Monitoramento Científico v2.4</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm text-center">
                    Insira os parâmetros de temperatura local, pressão barométrica, índice de umidade regional e campo magnético para rodar seu primeiro diagnóstico de engenharia física do Pará.
                  </p>
                  <button
                    type="button"
                    onClick={() => runSimulation()}
                    className="mt-4 bg-emerald-500 hover:bg-emerald-600 text-slate-900 text-xs font-bold px-4 py-2 rounded-lg transition-colors shadow"
                  >
                    Carregar Amostragem de Paragominas (Padrão)
                  </button>
                </div>
              )}
            </div>
            
          </section>

        </div>

        {/* Right Side: Telemetry logs and system variables */}
        <aside className="w-full lg:w-64 flex flex-col gap-4 shrink-0 lg:sticky lg:top-[110px] lg:max-h-[calc(100vh-130px)] overflow-y-auto">
          
          {/* Scenarios selection card */}
          <section id="scenarios-card" className="bg-white rounded-xl border border-slate-200 p-4 shrink-0 text-xs text-slate-600 space-y-3 shadow-sm">
            <h3 className="font-extrabold text-[#0F1B2D] uppercase tracking-wider text-[10.5px] flex items-center justify-center gap-1.5 border-b pb-2 border-slate-100 text-center">
              <Activity className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
              Cenários de Simulação
            </h3>
            <div className="flex flex-col gap-2">
              
              <button
                type="button"
                onClick={() => runSimulation({
                  temperature: 28.5,
                  tempUnit: 'C',
                  pressure: 1013.2,
                  humidity: 82,
                  geomagneticField: 24.8,
                  monitoringType: 'integrated',
                  isProfessorMode: true
                }, 'Cenário Normal')}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50/10 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 text-left"
              >
                <span className="bg-slate-800 text-white text-[9px] w-5 h-5 flex items-center justify-center rounded-full shrink-0 font-mono">1</span>
                <span className="truncate">Cenário Normal</span>
              </button>

              <button
                type="button"
                onClick={() => runSimulation({
                  temperature: 30.5,
                  tempUnit: 'C',
                  monitoringType: 'climatic',
                  isProfessorMode: true
                }, 'Aumento da Temp Global em 2°C')}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50/10 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 text-left"
              >
                <span className="bg-slate-800 text-white text-[9px] w-5 h-5 flex items-center justify-center rounded-full shrink-0 font-mono">2</span>
                <span className="truncate">Aquecimento +2°C</span>
              </button>

              <button
                type="button"
                onClick={() => runSimulation({
                  geomagneticField: 350.0,
                  monitoringType: 'geomagnetic',
                  isProfessorMode: true
                }, 'Tempestade Solar G5')}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:border-amber-500 hover:text-amber-700 hover:bg-amber-50/10 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 text-left"
              >
                <span className="bg-slate-800 text-white text-[9px] w-5 h-5 flex items-center justify-center rounded-full shrink-0 font-mono">3</span>
                <span className="truncate">Tempestade Solar Extrema G5</span>
              </button>

              <button
                type="button"
                onClick={() => runSimulation({
                  humidity: 90,
                  pressure: 1008.0,
                  monitoringType: 'air_quality',
                  isProfessorMode: true
                }, 'Dispersão de Poluentes Térmica')}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:border-blue-500 hover:text-blue-700 hover:bg-blue-50/10 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 text-left"
              >
                <span className="bg-slate-800 text-white text-[9px] w-5 h-5 flex items-center justify-center rounded-full shrink-0 font-mono">4</span>
                <span className="truncate">Dispersão de Gases</span>
              </button>

              <button
                type="button"
                onClick={() => runSimulation({
                  temperature: 34.5,
                  tempUnit: 'C',
                  geomagneticField: 15.0,
                  monitoringType: 'integrated',
                  isProfessorMode: true
                }, 'Radiação Solar Extrema')}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:border-red-500 hover:text-red-700 hover:bg-red-50/10 text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 text-left"
              >
                <span className="bg-slate-800 text-white text-[9px] w-5 h-5 flex items-center justify-center rounded-full shrink-0 font-mono">5</span>
                <span className="truncate text-red-600">Radiação Solar Extrema</span>
              </button>

            </div>
          </section>
          
          {/* Quick Guide and Constants list */}
          <section id="physics-help-card" className="bg-white rounded-xl border border-slate-200 p-4 shrink-0 text-xs text-slate-600 space-y-2.5">
            <h3 className="font-bold text-[#0F1B2D] uppercase tracking-wider text-[10px] flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
              Constantes Físicas SI
            </h3>
            <div className="grid grid-cols-2 gap-2 mt-1">
              {/* Gravidade */}
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2 text-center flex flex-col justify-between items-center min-h-[58px] hover:bg-slate-100/50 transition-colors">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Gravidade</span>
                <div className="text-slate-700 compact-math-equation overflow-visible my-0.5 select-all">
                  {renderMath("g_0 = 9.81 \\, \\text{m/s}^2")}
                </div>
              </div>
              
              {/* Campo Magnético */}
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2 text-center flex flex-col justify-between items-center min-h-[58px] hover:bg-slate-100/50 transition-colors">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Campo Geomag.</span>
                <div className="text-slate-700 compact-math-equation overflow-visible my-0.5 select-all">
                  {renderMath("B_\\oplus \\in [25, 65] \\, \\mu\\text{T}")}
                </div>
              </div>

              {/* Pressão */}
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2 text-center flex flex-col justify-between items-center min-h-[58px] hover:bg-slate-100/50 transition-colors">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Pressão</span>
                <div className="text-slate-700 compact-math-equation overflow-visible my-0.5 select-all text-emerald-600">
                  {renderMath("P_{\\text{atm}} = 101325 \\, \\text{Pa}")}
                </div>
              </div>

              {/* Temperatura */}
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2 text-center flex flex-col justify-between items-center min-h-[58px] hover:bg-slate-100/50 transition-colors">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Temperatura</span>
                <div className="text-slate-700 compact-math-equation overflow-visible my-0.5 select-all text-emerald-600">
                  {renderMath("T_0 = 298.15 \\, \\text{K} \\ (25^\\circ\\text{C})")}
                </div>
              </div>
            </div>
            <div className="bg-blue-50 text-blue-800 rounded p-2 text-[10px] leading-relaxed select-text mt-1">
              Para o Pará, o campo geomagnético decai para cerca de <strong className="text-blue-900">23-25 μT</strong> devido à Anomalia do Atlântico Sul (AMAS).
            </div>
          </section>

        </aside>

      </main>

    </div>
  );
}
