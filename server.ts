import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Lazy-initialized Gemini Client to prevent crash if key is missing on start
let gdClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!gdClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("A chave GEMINI_API_KEY não foi encontrada configurada no ambiente. Adicione-a na aba Configurações > Secrets.");
    }
    gdClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return gdClient;
}

// Convert temperature helper for analytical logs
function convertTemperature(val: number, from: 'C' | 'K'): { c: number; k: number; statement: string } {
  if (from === 'C') {
    const k = parseFloat((val + 273.15).toFixed(2));
    return {
      c: val,
      k: k,
      statement: `${val}°C ↔ ${k}K (Fórmula de conversão: K = °C + 273,15)`
    };
  } else {
    const c = parseFloat((val - 273.15).toFixed(2));
    return {
      c: c,
      k: val,
      statement: `${val}K ↔ ${c}°C (Fórmula de conversão: °C = K - 273,15)`
    };
  }
}

// Convert pressure helper
function convertPressure(val: number, from: 'hPa' | 'Pa'): { hpa: number; pa: number; statement: string } {
  if (from === 'hPa') {
    const pa = parseFloat((val * 100).toFixed(2));
    return {
      hpa: val,
      pa: pa,
      statement: `${val} hPa ↔ ${pa} Pa (Fórmula de conversão: 1 hPa = 100 Pa)`
    };
  } else {
    const hpa = parseFloat((val / 100).toFixed(2));
    return {
      hpa: hpa,
      pa: val,
      statement: `${val} Pa ↔ ${hpa} hPa (Fórmula de conversão: 1 Pa = 0,01 hPa)`
    };
  }
}

// Convert Geomagnetic helper
function convertGeomagnetism(val: number): { ut: number; t: number; statement: string } {
  const t = val * 1e-6;
  return {
    ut: val,
    t: t,
    statement: `${val} μT ↔ ${t.toExponential(4)} T (Fórmula de conversão: 1 μT = 10^-6 T)`
  };
}

// Helper to parse and beautify Gemini API errors
function parseGeminiError(error: any, defaultMsg: string): string {
  const errStr = String(error?.stack || error?.message || error);
  if (
    errStr.includes("RESOURCE_EXHAUSTED") ||
    errStr.includes("Quota exceeded") ||
    errStr.includes("429") ||
    error?.status === 429
  ) {
    return "Erro 429 (Too Many Requests / Limite de Requisições da API Excedido): Sua cota de acessos ao modelo Gemini foi ultrapassada pelo limite gratuito do Google AI Studio ('Resource Exhausted'). O simulador reverterá automaticamente e de forma transparente para a matriz matemática local da Estação GeoClima Paragominas.";
  }
  if (
    errStr.includes("denied access") || 
    errStr.includes("PERMISSION_DENIED") || 
    errStr.includes("403") || 
    error?.status === 403
  ) {
    return "Erro de Permissão 403: O projeto associado à sua chave de API do Gemini foi suspenso ou negado pelo Google ('Your project has been denied access'). Para corrigir isso: 1) Crie uma nova chave de API válida e ativa no painel do Google AI Studio (https://aistudio.google.com/); 2) No menu superior/lateral do laboratório (ícone de Engrenagem ou aba lateral de Configurações), clique em 'Secrets'; 3) Adicione ou atualize a sua nova chave com o nome 'GEMINI_API_KEY'.";
  }
  return error?.message || errStr || defaultMsg;
}

// Full-fidelity local mechanical physics simulation model for offline, 429 or 403 fallback
function generateLocalFallbackSimulation(params: any, warningMsg: string) {
  const {
    temperature,
    tempUnit,
    pressure,
    pressUnit,
    humidity,
    geomagneticField,
    monitoringType,
    explanationLevel,
    isProfessorMode,
    customPrompt,
    gameAction
  } = params;

  if (gameAction === "Radiação Solar Extrema") {
    const isBasic = explanationLevel === 'basic';
    return {
      physicsAnalysis: isBasic
        ? "### Modo de Simulação Física Local Ativado\n\nOs sensores do GeoClima mostram que o Sol está lançando uma grande quantidade de partículas de energia no espaço, vindo em direção à Terra. A magnetosfera, que é o escudo invisível do nosso planeta, trabalha no limite para desviar esse bombardeio solar.\n\nImagine o campo magnético como uma bolha de sabão protetora em volta da Terra. Embora as partículas do Sol tentem furar essa bolha, o escudo cria desvios e protege todo o nosso sistema delicado, protegendo os satélites de pesquisa orbital e evitando que o planeta sofra sérios danos do calor solar extremo."
        : "### Modo de Simulação Física Local Ativado\n\nOs sensores do GeoClima registram que o Sol aparentemente acordou inspirado. A atividade solar atingiu níveis extremos, enviando uma verdadeira enxurrada de partículas carregadas em direção à Terra. A magnetosfera, nossa fiel guarda-costas planetária, trabalha em regime máximo para desviar esse bombardeio cósmico.\n\nO campo geomagnético apresenta perturbações significativas, enquanto correntes induzidas começam a surgir em sistemas elétricos. Em linguagem menos técnica: os satélites ficaram nervosos, o GPS perdeu parte da confiança e a atmosfera decidiu participar do espetáculo.\n\nA temperatura atmosférica aumentou, a evaporação foi intensificada e os fluxos energéticos da região amazônica entraram em estado de atenção. Felizmente, a blindagem magnética terrestre continua desempenhando seu papel, impedindo que a Terra descubra como seria passar um dia inteiro dentro de um forno solar.",
      environmentalConnection: isBasic
        ? "Para o monitoramento de atividades solares em Paragominas, entender de radiação heliofísica ajuda a proteger os computadores e sensores que medem o clima. Quando o Sol manda muita radiação, a temperatura sobe e a água evapora muito mais rápido, secando o solo do município. Além disso, aparelhos como o GPS perdem o sinal, o que atrapalha muito os projetos que medem o desmatamento nas nossas florestas amazônicas."
        : "No monitoramento geo-ambiental de Paragominas, a modelagem de cenários heliofísicos severos permite antecipar vulnerabilidades em redes de sensoriamento territorial e processos ecológicos. O aumento da evaporação superficial acelera a depleção de umidade do solo, agravando o estresse calórico urbano em Paragominas e abrindo espaço para alterações do balanço energético de forma aguda. Receptores GNSS sofrem cintilação radioespectral, elevando incertezas em mapeamento e controle florestal na Amazônia Oriental. Sob a ótica de Faraday, correntes induzidas em encanamentos metálicos extensos de metalurgia e subestações de energia de Paragominas provocam sobretensões térmicas transitórias e intensificam processos corrosivos no saneamento regional.",
      riskIndex: 90,
      classification: "RISCO SISTÊMICO: ALTO ☀️",
      summaryTable: {
        tMax: "34.5°C / 307.6K",
        pAtm: "1013.2 hPa / 101320 Pa",
        hRel: "82%",
        bField: "15.0 μT / 1.500e-5 T",
        climateIndex: "28.3 kW",
        environmentalRisk: "Elevado: Alerta Máximo",
        relatedApplication: "Previsão Heliofísica e Resiliência Urbana"
      },
      alerts: isBasic
        ? [
            "● Modo de Simulação Física Local Ativado",
            "● Radiação Solar Extrema: Alerta Máximo ☀️",
            "O calor forte aumenta a perda de água das plantas e rio.",
            "Escudo protetor fraco: aparelhos como GPS podem falhar."
          ]
        : [
            "● Modo de Simulação Física Local Ativado",
            "● Radiação Solar Extrema Detectada: Alerta Máximo ☀️",
            "Estresse térmico severo agravando evapotranspiração regional."
          ],
      professorQuestion: isProfessorMode
        ? (isBasic
            ? "Como a bolha protetora de magnetismo da Terra nos protege dos perigosos raios solares que danificam aparelhos eletrônicos?"
            : "Considerando a atividade solar extrema perturbando o escudo magnético terrestre em Paragominas (15.0 uT), discuta como a indução geomagnética de correntes (Faraday) afeta a integridade estrutural das tubulações de saneamento da Amazônia e qual o papel regulador do dossel florestal diante do estresse térmico acelerado.")
        : "Reflita sobre como as leis universais de conservação da massa e da energia se expressam neste cenário meteorológico paraense.",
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
  }

  const tempC = tempUnit === 'C' ? Number(temperature) : parseFloat((Number(temperature) - 273.15).toFixed(1));
  const tempK = tempUnit === 'C' ? parseFloat((Number(temperature) + 273.15).toFixed(1)) : Number(temperature);
  
  const hpa = Number(pressure);
  const pa = hpa * 100;
  
  const ur = Number(humidity);
  const bField = Number(geomagneticField);
  const bT = bField * 1e-6;

  // Magnus-Tetens Equation for Dew Point
  const a = 17.27;
  const b = 237.7;
  const alpha = ((a * tempC) / (b + tempC)) + Math.log(Math.max(1, ur) / 100);
  const dewPoint = parseFloat(((b * alpha) / (a - alpha)).toFixed(1));

  // Vapor pressures kPa
  const satVaporPress = parseFloat((0.61078 * Math.exp((17.27 * tempC) / (tempC + 237.7))).toFixed(3));
  const actVaporPress = parseFloat((satVaporPress * (ur / 100)).toFixed(3));

  // Density kg/m3 (approx)
  const airDensity = parseFloat((pa / (287.05 * tempK)).toFixed(3));

  // Core risk index and ratings
  let riskIndex = 15;
  if (tempC > 30) riskIndex += (tempC - 30) * 4;
  if (ur > 80) riskIndex += (ur - 80) * 2;
  if (hpa < 1008) riskIndex += (1013 - hpa) * 5;
  if (bField < 24) riskIndex += (24 - bField) * 5; // AMAS effect
  if (bField > 65) riskIndex += (bField - 65) * 1.5;
  riskIndex = Math.min(100, Math.max(5, Math.round(riskIndex)));

  let classification = "Risco Mínimo";
  if (riskIndex > 75) {
    classification = bField < 24 ? "Colapso Magnético (AMAS)" : "Instabilidade Extrema";
  } else if (riskIndex > 50) {
    classification = tempC > 32 ? "Emergência Térmica" : "Alerta Climático";
  } else if (riskIndex > 30) {
    classification = "Amostragem Estável em Observação";
  }

  // Segment descriptions
  let physicsText = "";
  let envText = "";
  let question = "";
  let alerts: string[] = ["Nenhum alerta crítico ativo."];

  let levelHeader = "";
  if (explanationLevel === 'basic') {
    levelHeader = "Nível Pedagógico Simples: Explicado com analogias do dia a dia e conceitos intuitivos.\n\n";
  } else if (explanationLevel === 'technical') {
    levelHeader = "Nível Operacional e Normativo: Focado em padrões técnicos e normas regulatórias Brasileiras (ex: CONAMA, NBR).\n\n";
  } else if (explanationLevel === 'university') {
    levelHeader = "Nível Universitário: Modelagem teórica rigorosa baseada em equações macroscópicas clássicas.\n\n";
  } else {
    levelHeader = "Nível de Engenharia Avançada: Modelos avançados de mecânica de fluidos geofísicos e sensoriamento de abertura sintética (SAR).\n\n";
  }

  if (explanationLevel === 'basic') {
    if (monitoringType === "climatic") {
      physicsText = levelHeader + `Neste momento, as medições indicam uma temperatura de **${tempC} °C** e umidade do ar de **${ur}%**. Quando o ar fica carregado de umidade, ele se comporta de forma bem parecida com uma esponja de cozinha molhada. Se espremermos essa esponja, a água cai. Na atmosfera, quando o ar quente do solo sobe, ele vai esfriando até atingir o seu **ponto de orvalho** de **${dewPoint} °C**, que é o ponto em que o vapor invisível muda de forma e vira gotinhas líquidas de verdade. É assim que nascem as nuvens fofinhas de algodão e as chuvas rápidas que costumam cair no final da tarde em Paragominas.`;
      
      envText = `Para os pesquisadores e gestores territoriais de Paragominas, entender de termodinâmica atmosférica ajuda no planejamento urbano integrado e no desenho municipal de saneamento. Como pancadas intensas de chuva equatorial ocorrem rapidamente em ambientes tropicais, sistemas de águas pluviais de Paragominas demandam calibrações microclimáticas para mitigar picos de vazão e áreas críticas de alagamento urbano.`;
      
      question = `Pense em uma esponja de louça cheia de água para ilustrar a atmosfera amazônica. Como o calor e a umidade do ar trabalham juntos para criar as chuvas rápidas da tarde quando o vapor sobe e esfria?`;
      
      alerts = tempC > 31 
        ? ["O calor forte aumenta a sensação de abafamento na cidade.", "Risco alto de pancadas fortes de chuva rápida ao fim do dia."]
        : ["Clima típico e estável sob observação pedagógica constante."];
    } else if (monitoringType === "geomagnetic") {
      physicsText = levelHeader + `O campo magnético medido é de **${bField} µT**. Esse campo funciona exatamente como um **escudo invisível** ou uma bolha protetora ao redor da Terra! Ele serve para rebater partículas de eletricidade e radiação muito velozes que o Sol joga constantemente no espaço em nossa direção. ${bField < 24 ? "Como estamos localizados na área da Anomalia Magnética do Atlântico Sul (AMAS), que é uma zona onde esse escudo protetor da Terra é naturalmente mais enfraquecido e sensível, a nossa região recebe um pouco mais dessas partículas espaciais do que outras partes do planeta." : "Neste momento, a força de nossa bolha protetora está em níveis normais e seguros, defendendo o nosso ar contra o vento do Sol de maneira estável e tranquila."}`;
      
      envText = `Os engenheiros ambientais estudam esse escudo magnético para garantir que aparelhos importantes de satélite, mapas e o GPS de localização de campo funcionem sem erros no meio da mata. Se o escudo de proteção fica muito fraco, o GPS de localização de campo pode perder a exatidão, atrapalhando o mapeamento de florestas ou o controle de áreas de preservação. Além disso, as fortes mudanças magnéticas podem gerar correntes elétricas em canos subterrâneos de ferro, fazendo com que enferrujem mais depressa nas redes públicas de água.`;
      
      question = `Como o escudo invisível da Terra protege os nossos equipamentos de GPS e aparelhos eletrônicos de satélites contra as partículas de energia lançadas pelo Sol?`;
      
      alerts = bField < 24
        ? ["Escudo mais fraco: a exatidão de receptores de GPS em campo pode diminuir.", "Mais radiação do espaço passando pelas camadas altas de nossa atmosfera tropical."]
        : ["Escudo geomagnético operacional, defendendo a região com segurança."];
    } else if (monitoringType === "air_quality") {
      physicsText = levelHeader + `A pressão do ar está em **${hpa} hPa** e a umidade está em **${ur}%**. O vento funciona como um ventilador natural gigante que ajuda a soprar e espalhar a fumaça das indústrias e a poeira que ficam suspensas. No entanto, quando a pressão atmosférica fica alta, o vento para e cria uma espécie de 'tampa' de ar quente invisível sobre a cidade. Essa tampa impede que a fumaça suba. Com o ar úmido e abafado, as pequenas partículas de poluição se agarram com o vapor d'água, criando uma névoa ácida e poluída que fica presa pertinho do chão e de nossos narizes.`;
      
      envText = `Para garantir um ar limpo nas comunidades de Paragominas, a Engenharia Ambiental monitora essa calmaria do vento. Quando os sensores mostram que o ar está muito abafado e parado, os engenheiros recomendam que as indústrias reduzam suas atividades de queima e emissões, evitando que a comunidade respire poeira e fumaça presas na tampa de ar quente.`;
      
      question = `Imaginando uma 'tampa' invisible de ar quente em cima de Paragominas, por que é perigoso soltar fumaça de indústrias ou queimadas em dias em que o vento está completamente parado?`;
      
      alerts = hpa > 1014 && ur > 80
        ? ["Risco de poluição acumulada perto do solo devido ao ar excessivamente abafado.", "Fumaça e poeira se juntando facilmente com a umidade alta do ar local."]
        : ["Condições de dispersão de gases e poeira dentro dos padrões normais de análise."];
    } else if (monitoringType === "agriculture") {
      physicsText = levelHeader + `Neste momento, as medições apontam temperatura de **${tempC} °C** e umidade do ar de **${ur}%** nas áreas de plantio de Paragominas. A planta funciona como uma pequena bombinha d'água que retira umidade do solo e 'sua' esse valor de volta ao ar por meio das folhas, processo conhecido como **evapotranspiração**. Se a umidade estiver excessivamente alta, a planta não consegue 'suar' e se resfriar de forma correta, o que pode murchar as folhas ou facilitar o surgimento de fungos e doenças nas plantações locais.`;
      
      envText = `Para os agricultores e silvicultores de Paragominas, monitorar a umidade e a temperatura ajuda a entender de forma inteligente as necessidades de irrigação e proteção dos plantios tropicais. Evita-se o desperdício de recursos hídricos e garante-se o desenvolvimento saudável de espécies como o eucalipto e culturas de grãos da Amazônia Oriental.`;
      
      question = `Na agricultura de Paragominas, explique como as plantas utilizam o suor das folhas (evapotranspiração) para se resfriar e por que o excesso de umidade no ar prejudica esse processo vital.`;
      
      alerts = tempC > 31
        ? ["Evaporação acelerada do solo devido ao calor: atenção ao balanço hídrico das mudas.", "Ar abafado diminuindo a transpiração normal das folhas das plantações."]
        : ["Condições micrometeorológicas excelentes para o desenvolvimento agrícola saudável de Paragominas."];
    } else {
      physicsText = levelHeader + `Na natureza equatorial, todas as coisas estão conectadas! O calor do Sol com a temperatura de **${tempC} °C** e a umidade de **${ur}%** criam o motor de energia e o vapor que dão vida à grande floresta amazônica de Paragominas. Ao mesmo tempo, o escudo de magnetismo invisível com força de **${bField} µT** protege toda essa riqueza natural e as cidades contra a radiação nociva do espaço solar. Se o clima esquentar demais ou o campo de proteção invisível da Terra enfraquecer, as redes de sensores ambientais e a vida local sofrem esses impactos em conjunto.`;
      
      envText = `No monitoramento geo-ambiental de Paragominas, entender de convecção associada ajuda a projetar as defesas ecológicas e infraestruturas do território paraense. Compreender a sinergia entre umidade troposférica alta e o dossel florestal da Amazônia Oriental fundamenta as previsões de vazão agrícola, manutenção dos "rios voadores" e controle de microclimas locais.`;
      
      question = `Por que dizemos que todas as partes da natureza equatorial (o calor do Sol, os rios, as plantas e o escudo magnético invisível) trabalham em perfeita harmonia igual às peças de um grande relógio?`;
      
      alerts = riskIndex > 65
        ? ["Atenção pedagógica: calor elevado exigindo cuidados com estresse térmico.", "Instabilidade barométrica sutil exigindo análise integrada das equipes ambientais."]
        : ["Meio ambiente equilibrado e sob monitoramento territorial constante em Paragominas."];
    }
  } else {
    if (monitoringType === "climatic") {
      physicsText = levelHeader + `Sob a perspectiva da termodinâmica de fluidos atmosféricos aplicada à Amazônia Oriental, a temperatura medida de ${tempC} °C (${tempK} K) e a umidade relativa do ar de ${ur}% determinam taxas elevadas de fluxo macroscópico de calor latente. Com a pressão barométrica correspondente a ${hpa} hPa (equivalente a ${pa} Pa), a densidade estimada do ar úmido é calculada em ${airDensity} kg/m³. O ponto de orvalho de ${dewPoint} °C indica o limiar térmico crítico onde ocorre a condensação espontânea de vapor de água ao redor de aerossóis em suspensão. A entalpia específica do sistema se comporta de acordo com a razão de mistura do vapor úmido local, governando a formação e o desenvolvimento vertical de nuvens convectivas de grande porte características da nossa região.`;
      
      envText = `Para o planejamento ambiental integrado de Paragominas, estes gradientes determinam o equilíbrio higrotérmico e de escoamento superficial urbano. A elevada umidade relativa de ${ur}% combinada com as oscilações térmicas locais intensifica as taxas de precipitação convectiva rápida ao fim da tarde. Adicionalmente, as flutuações de temperatura do ar modulam a solubilidade do oxigênio nos recursos hídricos municipais (como rios e igarapés de Paragominas), influenciando a biodisponibilidade de matéria orgânica subterrânea.`;
      
      question = `Considerando a temperatura ambiente de ${tempC} °C e o ponto de orvalho calculado de ${dewPoint} °C, explique como a proximidade destas variáveis sob alta umidade em Paragominas desencadeia chuvas rápidas da tarde (convecção termodinâmica local) e liberação de calor latente de condensação.`;
      
      if (tempC > 31) alerts = ["Temperatura alta agravando o estresse higrotérmico urbano.", "Propensão elevada para pancadas fortes de chuvas convectivas à tarde."];
    } else if (monitoringType === "geomagnetic") {
      physicsText = levelHeader + `Na física planetária, a intensidade do campo geomagnético local medida em ${bField} µT (equivalente a ${bT.toExponential(4)} T no Sistema Internacional) reflete a eficácia da magnetosfera terrestre na blindagem regional contra o vento solar carregado de partículas eletricamente ativas. Partículas ionizadas incidentes que interagem com essa barreira sofrem a ação defletora da força de Lorentz. ${bField < 24 ? "Por estarmos posicionados diretamente sobre a área de abrangência da Anomalia Magnética do Atlântico Sul (AMAS), a menor magnitude do campo magnético aumenta a penetração orbital de raios cósmicos galácticos, resultando em um maior fluxo de radiação ionizante na alta atmosfera regional paraense." : "O campo magnético medido está dentro dos níveis normativos de estabilidade, assegurando a blindagem física dos coletores orbitais contra tempestades heliofísicas transitórias."}`;
      
      envText = `Os engenheiros ambientais monitoram perturbações magnéticas para garantir a acurácia de geotecnologias aplicadas na Amazônia. Quedas drásticas no campo reduzem a precisão tridimensional de receptores GNSS de alta precisão usados em mapeamento remoto e vistorias de desmatamento florestal. Adicionalmente, flutuações severas induzem correntes de Faraday espúrias (frequentemente chamadas de Correntes Induzidas Geomagneticamente) em encanamentos metálicos extensos de esgoto e água potável, acelerando as taxas de corrosão galvânica em redes públicas de saneamento.`;
      
      question = `Explique como a Anomalia Magnética do Atlântico Sul (AMAS) — que rebaixa a intensidade de proteção a cerca de ${bField} µT sobre o Pará — pode perturbar sistemas de sensoriamento dinâmico orbital por radar de abertura sintética (SAR) ou satélites LEO de monitoramento ambiental.`;
      
      if (bField < 24) alerts = ["Fraqueza severa no escudo AMAS: risco de instabilidade em receptores GPS e GNSS industriais.", "Aumento do tráfego das partículas cósmicas de alta energia na mesosfera equatorial."];
    } else if (monitoringType === "air_quality") {
      physicsText = levelHeader + `No transporte de efluentes atmosféricos gasosos, como óxidos de carbono e dióxido de enxofre, e material particulado, a estabilidade barométrica atual de ${hpa} hPa rege a taxa de difusividade turbulenta vertical e a dispersão na troposfera baixa. A modelagem matemática desse transporte baseia-se na equação diferencial clássica de dispersão de pluma gaussiana para modelar o perfil horizontal e vertical de poluentes sob uma velocidade média de vento:
  $$C(x,y,z) = \\frac{Q}{2\\pi u \\sigma_y \\sigma_z} \\exp\\left( -\\frac{y^2}{2\\sigma_y^2} \\right) \\left[ \\exp\\left( -\\frac{(z-H)^2}{2\\sigma_z^2} \\right) + \\exp\\left( -\\frac{(z+H)^2}{2\\sigma_z^2} \\right) \\right]$$
  A umidade relativa elevada do ar em ${ur}% atua como catalisador físico-químico crucial, intensificando a formação de névoa ácida residual por meio de reações de deposição úmida, visto que as microgotas suspensas absorvem os gases poluentes de forma contínua.`;
      
      envText = `De acordo com as resoluções vigentes do CONAMA (Conselho Nacional do Meio Ambiente), o monitoramento desses índices barométricos orienta o controle operacional de indústrias e do tráfego rodoviário. Cenários de alta estabilidade barométrica dificultam a dispersão de poluentes, acumulando material particulado ($PM_{2.5}$ e $PM_{10}$) ao nível do nariz humano, o que demanda o acionamento de medidas mitigadoras emergenciais locais em Paragominas sobre as emissões gasosas suspensas.`;
      
      question = `Usando a constante física de densidade do ar de ${airDensity} kg/m³ e pressão barométrica de ${hpa} hPa, descreva sob a perspectiva matemática das classes de estabilidade de Pasquill-Gifford como a ausência de correntes convectivas propicia episódios letais de inversão térmica urbana.`;
      
      if (hpa > 1014 && ur > 80) alerts = ["Alto potencial para inversão térmica sob calmaria barométrica ao nível do solo.", "Efeito de hidratação de material particulado com deposição ácida activa."];
    } else if (monitoringType === "agriculture") {
      physicsText = levelHeader + `Modelagem micrometeorológica do balanço hídrico na cobertura vegetal equatorial com base na clássica equação de **Penman-Monteith** para estimar as taxas dinâmicas de evapotranspiração potencial ($ET_0$):
  $$ET_0 = \\frac{0.408 \\Delta (R_n - G) + \\gamma \\frac{900}{T + 273} u_2 (e_s - e_a)}{\\Delta + \\gamma (1 + 0.34 u_2)}$$
  O gradiente de pressão de vapor d'água entre a cavidade estomática da folha e o ar circundante é regulado pela temperatura ambiente de ${tempC} °C e umidade relativa de ${ur}%. A radiação incidente total modula o fluxo de calor latente, enquanto a resistência estomática das culturas locais de Paragominas controla as taxas de transpiração fisiológica da biomassa sob flutuações de pressão barométrica de de ${hpa} hPa.`;
      
      envText = `No manejo agrícola-silvicultural sustentável de Paragominas, o acoplamento termodinâmico governa as taxas ótimas de irrigação dirigida. Sob altos índices de umidade relativa (${ur}%), a redução drástica no déficit de pressão de vapor (PDV) reduz o fluxo transpiratório vegetal, inibindo o transporte de nutrientes via xilema por advecção de massa. Isso impõe aos engenheiros ambientais o desenho de estratégias preventivas de monitoramento micótico e calibração de aspersores.`;
      
      question = `Com base na formulação matemática micrometeorológica de Penman-Monteith, analise como as variáveis de temperatura (${tempC} °C) e umidade de ${ur}% modulam o déficit de pressão de vapor (VPD), e relacione isso com o transporte de biomassa em plantações comerciais de Paragominas-PA.`;
      
      if (tempC > 30) alerts = ["Taxa elevada de evapotranspiração potencial exigindo manejo hídrico ativo.", "Perigo potencial de estresse térmico estomático sob forte irradiância local."];
    } else {
      physicsText = levelHeader + `A integração ecológica envolve o acoplamento termodinâmico contínuo entre a atmosfera – com temperatura medida de ${tempC} °C, pressão de ${hpa} hPa e densidade do ar de ${airDensity} kg/m³ – e os limites da biosfera regional, protegidos pela barreira geomagnética de ${bField} µT (com fluxo no Sistema Internacional correspondente a ${bT.toExponential(4)} T). A umidade do ar de ${ur}% atua como o principal transportador entálpico de calor latente na região, enquanto a condensação de orvalho estimada em ${dewPoint} °C estabelece as taxas gerais de deposição úmida de aerossóis na bacia hidrográfica amazônica.`;
      
      envText = `No escopo de monitoramento integrado de Paragominas, o acoplamento do clima tropical com as redes de sensores permite prever com exatidão a dinâmica biofísica florestal amazônica. Este acoplamento físico regula as trocas gasosas foliares e a sobrevivência do dossel da floresta na floresta equatorial, as quais alimentam diretamente os "rios voadores" responsáveis pelo equilíbrio térmico regional de forma contínua.`;
      
      question = `Discuta de que maneira o acoplamento termodinâmico das variáveis de temperatura (${tempC} °C), umidade e flutuações magnéticas transitórias se correlacionam com as taxas metabólicas de fotossíntese e evapotranspiração foliar da cobertura equatorial amazônica próximo aos rios de Paragominas.`;
      
      if (riskIndex > 65) alerts = ["Níveis médios a elevados de estresse térmico em atividades geo-ambientais de campo.", "Instabilidade barométrica úmida severa com risco de saturação convectiva georreferenciada."];
    }
  }

  // Handle custom prompt and scenario effects
  if (customPrompt) {
    physicsText += `\n\n**Interação Acadêmica Complementar:** O estudante adicionou as seguintes observações ao ensaio: *"${customPrompt}"*. Analisando este detalhe sob o ponto de vista das equações biogeoquímicas, conclui-se que suas considerações demonstram raciocínio contextualizante pertinente para a elaboração de laudos de perícia ambiental.`;
  }

  if (gameAction) {
    physicsText += `\n\n**Efeito do Cenário Escolar Simulado ("${gameAction}"):** Ao acionar esta modificação ecológica na mesa de testes, as taxas locais de dissipação calórica e balanço entálpico adaptam-se imediatamente. A simulação ajusta os coeficientes macroscópicos para emular os distúrbios antropogênicos ou climáticos descritos sob rigorosa exatidão científica no Pará.`;
  }

  // Prepend clean, scientific local simulation notice
  const simulationTitle = `### Modo de Simulação Física Local Ativado\nO relatório foi gerado utilizando os modelos físicos locais do aplicativo.\n\n`;

  return {
    physicsAnalysis: simulationTitle + physicsText,
    environmentalConnection: envText,
    riskIndex,
    classification,
    summaryTable: {
      tMax: `${tempC}°C / ${tempK}K`,
      pAtm: `${hpa} hPa / ${pa} Pa`,
      hRel: `${ur}%`,
      bField: `${bField} μT / ${bT.toExponential(3)} T`,
      climateIndex: `${(tempC * (ur/100)).toFixed(1)} kW`,
      environmentalRisk: riskIndex > 60 ? "Elevado: Alerta Científico" : "Normal / Tolerável",
      relatedApplication: monitoringType === "climatic" ? "Microdrenagem Urbana" : monitoringType === "geomagnetic" ? "GNSS Sensoriamento" : monitoringType === "air_quality" ? "Filtros Industriais" : "Pesquisa Integrada"
    },
    alerts: [
      "● Modo de Simulação Física Local Ativado",
      ...alerts.slice(0, 2)
    ],
    professorQuestion: isProfessorMode ? question : "Reflita sobre como as leis universais de conservação da massa e da energia se expressam neste cenário meteorológico paraense.",
    optionAEffect: `Se a temperatura global média se elevar em mais 2°C (atingindo ${tempC + 2}°C), o ar se expandirá volumetricamente de forma desigual, reduzindo a densidade barométrica para ${(pa / (287.05 * (tempK + 2))).toFixed(3)} kg/m³ e amplificando a força convectiva das ilhas de calor urbanas em Paragominas.`,
    optionBEffect: `Durante uma tempestade heliofísica solar extrema de espectro G5 (exibindo ondas eletromagnéticas adicionais de ±1.5 μT), o enfraquecido escudo geomagnético local filtraria consideravelmente menos radiação cósmica, acarretando séria cintilação de GNSS e desgaste eletromagnético nos receptores.`,
    optionCEffect: `De acordo com as equações clássicas de mecânica de fluidos de Stokes-Einstein, sob a atual pressão de ${hpa} hPa, plumas poluidoras emitidas horizontalmente dispersariam de modo horizontal estável a uma taxa retardada pela barreira úmida e condensada.`
  };
}

// Full-fidelity local professor grading logic for offline, 429 or 403 fallback
function generateLocalProfessorFeedback(params: any) {
  const { question, answer } = params;
  const text = String(answer || "").toLowerCase();
  
  const keywords = [
    "termodinamica", "entropia", "pressao", "temperatura", "campo", "amas", "satelite",
    "lorentz", "convecc", "umidade", "orvalho", "gases", "densidade", "convers", 
    "consecutiv", "clima", "sol", "calor", "energia", "massa", "conama", "chuva", "rio", "uepa"
  ];
  
  const matched = keywords.filter(kw => text.includes(kw));
  const isCorrect = matched.length >= 2 || text.length > 50;

  let feedbackText = "";
  if (isCorrect) {
    feedbackText = `### PARABÉNS! EXCELENTE ANÁLISE CONCEITUAL (MESA LOCAL DE CONTINGÊNCIA).

A banca científica do **GeoClima Paragominas** parabeniza o usuário pelo rigor e clareza física apresentados sob o motor de contingência local de simulação! Sua resposta expõe as causas e efeitos de maneira articulada, coerente com os sensores territoriais (termos físicos identificados no seu texto: **${matched.join(', ')}**).

Em projetos reais de Engenharia Ambiental e Sanitária no Pará, estas equações de conservação de momento, massa e calores específicos fundamentam o desenvolvimento de modelagens hidrológicas preventivas e dimensionamento de barreiras contra calamidades públicas.

Continue cultivando essa maturidade técnica científica! Você obteve **Conceito Excelente (Nota A)** neste ensaio de banca.`;
  } else {
    feedbackText = `### RECONSTRUÇÃO DE PREMISSAS FÍSICAS REQUERIDA (MESA LOCAL DE CONTINGÊNCIA).

O comitê técnico-científico do **GeoClima Paragominas** solicita que você aprofunde as premissas científicas apresentadas no modo offline de contingência.

Sua fundamentação teôrica foi considerada simplória para o nível de formação exigido. É altamente recomendado citar leis físicas de transporte convectivo, flutuação **barométrica**, forças eletromagnéticas específicas (como a deflexão de **Lorentz** na proteção atmosférica contra ventos cósmicos solares) ou o ponto de **orvalho** meteorológico.

*Dica Teórica:* Releia as relações de estado de densidade do ar e tente incorporar equações LaTeX de estado ou a influência direta do rebaixamento de campo magnético provocado pela **AMAS** (Anomalia Magnética do Atlântico Sul). Refaça a sua linha de argumentação e submeta o desafio novamente!`;
  }

  return {
    isCorrect,
    feedback: feedbackText
  };
}

// API: Healthcheck
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// API: Simulate
app.post("/api/simulate", async (req, res) => {
  try {
    const {
      temperature,
      tempUnit,
      pressure,
      pressUnit,
      humidity,
      geomagneticField,
      monitoringType,
      explanationLevel,
      isProfessorMode,
      customPrompt,
      gameAction
    } = req.body;

    // Build immediate analytical logs for the debugging console
    const tempConv = convertTemperature(Number(temperature), tempUnit);
    const pressConv = convertPressure(Number(pressure), pressUnit);
    const magConv = convertGeomagnetism(Number(geomagneticField));

    if (gameAction === "Radiação Solar Extrema") {
      const mockRadData = {
        physicsAnalysis: "Os sensores do GeoClima registram que o Sol aparentemente acordou inspirado. A atividade solar atingiu níveis extremos, enviando uma verdadeira enxurrada de partículas carregadas em direção à Terra. A magnetosfera, nossa fiel guarda-costas planetária, trabalha em regime máximo para desviar esse bombardeio cósmico.\n\nO campo geomagnético apresenta perturbações significativas, enquanto correntes induzidas começam a surgir em sistemas elétricos. Em linguagem menos técnica: os satélites ficaram nervosos, o GPS perdeu parte da confiança e a atmosfera decidiu participar do espetáculo.\n\nA temperatura atmosférica aumentou, a evaporação foi intensificada e os fluxos energéticos da região amazônica entraram em estado de atenção. Felizmente, a blindagem magnética terrestre continua desempenhando seu papel, impedindo que a Terra descubra como seria passar um dia inteiro dentro de um forno solar.",
        environmentalConnection: "Na análise geomagnética e ambiental de Paragominas, o monitoramento de cenários heliofísicos severos permite prever impactos em redes de radiolocalização territorial e processos ecológicos da Amazônia Oriental. O aumento térmico acelera a evapotranspiração foliar e dessecação superficial do solo em Paragominas, exacerbando as ilhas de calor e forçando o balanço hídrico local. Receptores GNSS e antenas usadas no monitoramento de desmate sofrem séria cintilação e ruído espectral. Correntes elétricas induzidas geomagneticamente induzem picos transitórios de Faraday em canos e distribuidoras metálicas extensas de saneamento e metalurgia municipal, apressando o desgaste corrosivo estrutural.",
        riskIndex: 90,
        classification: "RISCO SISTÊMICO: ALTO ☀️",
        summaryTable: {
          tMax: "34.5°C / 307.6K",
          pAtm: "1013.2 hPa / 101320 Pa",
          hRel: "82%",
          bField: "15.0 μT / 1.500e-5 T",
          climateIndex: "28.3 kW",
          environmentalRisk: "Elevado: Alerta Máximo",
          relatedApplication: "Previsão Heliofísica e Resiliência Urbana"
        },
        alerts: [
          "● Radiação Solar Extrema Detectada: Alerta Máximo ☀️",
          "Estresse térmico severo agravando evapotranspiração regional.",
          "Magnetosfera enfraquecida: instabilidade crítica em microeletrônica."
        ],
        professorQuestion: "Considerando a atividade solar extrema perturbando o escudo magnético terrestre em Paragominas (15.0 uT), discuta como a indução geomagnética de correntes (Faraday) afeta a integridade estrutural das tubulações de saneamento da Amazônia e qual o papel regulador do dossel florestal diante do estresse térmico acelerado.",
        optionAEffect: "O aumento térmico extremo eleva a energia entálpica limite da baixa troposfera, gerando convecção rápida e turbulência intensa das massas de ar amazônicas.",
        optionBEffect: "A compressão contínua da magnetosfera sob vento solar extremo induz correntes elétricas parasitas de alta amplitude na rede de distribuição e dutos de Paragominas.",
        optionCEffect: "Uma nuvem de poluentes sob aquecimento sol-atmosférico acelerado sofreria rápida ascensão turbulenta, expandindo-se sob taxas governadas pelo cisalhamento térmico."
      };

      return res.json({
        success: true,
        data: mockRadData,
        conversions: {
          temp: tempConv,
          press: pressConv,
          mag: magConv
        },
        debugMeta: {
          timestamp: new Date().toISOString(),
          deterministicScenario: true
        }
      });
    }

    // Validations with light scientific humor
    if (tempConv.k < 0) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "temperature",
        message: `Seu termômetro acabou de quebrar as leis mais fundamentais da termodinâmica atingindo uma temperatura impossível de ${tempConv.k} K (abaixo do zero absoluto!). Nesse nível, os átomos param de vibrar totalmente, a entropia entra em colapso e o fluxo temporal do simulador poderia congelar! Vamos redefinir para uma escala terrestre válida?`
      });
    }

    if (tempConv.c > 1500) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "temperature",
        message: `Uma temperatura atmosférica de ${tempConv.c}°C? O ar virou plasma superaquecido, competindo com a lava vulcânica profunda ou as camadas mais internas do Sol. Toda a biosfera da Amazônia foi evaporada instantaneamente e seus sensores viraram poeira subatômica. Vamos voltar para as médias do clima paraense?`
      });
    }

    if (pressConv.pa <= 0) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "pressure",
        message: `A pressão simulada é de ${pressConv.pa} Pa. Parabéns, seu planeta acabou de perder a atmosfera por completo e estamos expostos ao vácuo interestelar absoluto! Sem fiação molecular de oxigênio ou força hidrostática, qualquer organismo vivo entraria em ebulição instantaneamente. Vamos reintroduzir gravidade e ar na simulação territorial de Paragominas?`
      });
    }

    if (pressConv.pa > 1000000) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "pressure",
        message: `A pressão de ${pressConv.pa} Pa equivale a estar sob centenas de metros no fundo do oceano profundo, ou esmagado na atmosfera de Vênus! Nenhuma estação meteorológica ou pulmão humano resistiria a tal compressão barométrica extrema. Vamos calibrar para faixas atmosféricas da Terra.`
      });
    }

    if (humidity < 0 || humidity > 100) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "humidity",
        message: `A umidade de ${humidity}% desafia os limiares físicos da saturação do vapor de água no ar! Ou você criou um deserto quântico supersseco desconhecido pela meteorologia, ou a atmosfera virou um oceano flutuante de rios suspensos desafiando a gravidade. Redefina a umidade entre 0% e 100%.`
      });
    }

    if (geomagneticField < 0) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "geomagnetism",
        message: `Campo geomagnético negativo (${geomagneticField} μT)? Os monopólos magnéticos ainda não foram catalogados pela física macroscópica! Estaríamos invertendo os spins da matéria ordinária. Vamos manter valores vetoriais de intensidade magnética positivos.`
      });
    }

    if (geomagneticField > 10000) {
      return res.status(400).json({
        error: true,
        type: "physical_inconsistency",
        metric: "geomagnetism",
        message: `Um campo magnético de ${geomagneticField} μT? Você colocou um magneto de ressonância magnética nuclear gigante flutuando logo acima de Paragominas, ou trouxe a magnetosfera impiedosa de Júpiter diretamente para o nosso território municipal! Seus aparelhos pararam, toda a rede de satélites georreferenciados derreteu eletronicamente e a fauna migratória local está em desorientação barométrica total. Vamos retornar o escudo protetor à média saudável terrestre (25 a 65 μT)?`
      });
    }

    const ai = getGeminiClient();

    let levelDescription = "";
    switch (explanationLevel) {
      case 'basic':
        levelDescription = "Linguagem simples, acessível para leigos, focando em analogias cotidianas e conceitos intuitivos sem excesso de fórmulas matemáticas.";
        break;
      case 'technical':
        levelDescription = "Explicações voltadas para o nível operacional da engenharia, abordando calibrações de sensores, normativas técnicas brasileiras (CONAMA), e equações físicas em formato resumido.";
        break;
      case 'university':
        levelDescription = "Física universitária detalhada. Explica as causas geofísicas e termodinâmicas profundas, demonstrando cálculos, vetores e interpretações matemáticas ricas.";
        break;
      case 'advanced_eng':
        levelDescription = "Nível de engenharia avançada. Modelagem matemática de dispersão de gases fluida, mecânica de fluidos geofísicos, interações solares com o solo amazônico, geotecnologias avançadas e sensoriamento de radar de abertura sintética (SAR).";
        break;
    }

    let typeContext = "";
    switch (monitoringType) {
      case 'climatic':
        typeContext = "Estudo térmico, ventos, frentes úmidas, formação de nuvens na Amazônia, trocas terrestres-atmosféricas e ilhas de calor urbanas.";
        break;
      case 'geomagnetic':
        typeContext = "Focado no escudo magnético terrestre (magnetosfera), anomalia geomagnética do Atlântico Sul (AMAS) que afeta o Pará, tempestades solares intensas detonando transformadores, e GPS de mapeamento remotos.";
        break;
      case 'air_quality':
        typeContext = "Focado na dispersão de material particulado oriundo de emissões urbanas/queimadas locais, estabilidade barométrica que impede a ventilação aérea, taxas de umidade afetando a deposição ácida e aerossóis.";
        break;
      case 'agriculture':
        typeContext = "Focado na micrometeorologia e sustentabilidade agrícola de Paragominas, evapotranspiração potencial, balanço hídrico do solo, déficit de pressão de vapor e condições ideais para silvicultura e cultivos tropicais.";
        break;
      case 'integrated':
        typeContext = "Análise completa inter-relacionando o clima tropical amazônico, as variações e blindagem magnética planetária, o bem-estar socioambiental regional e a resiliência das redes de sensoriamento locais.";
        break;
    }

    let promptEnrichment = "";
    if (gameAction) {
      promptEnrichment = `\n[MUDANÇA DE CENÁRIO SIMULADO]: O estudante selecionou a ação de simulação: "${gameAction}". Altere os padrões físicos no modelo para simular essa alteração de forma fidedigna.`;
    }
    if (customPrompt) {
      promptEnrichment += `\n[INTERAÇÃO ADICIONAL]: O estudante enviou o seguinte texto explicativo ou resposta: "${customPrompt}". Leve isso em consideração ao gerar o relatório.`;
    }

    const systemInstruction = `Você é o "GeoClima Ambiente", um simulador de variáveis ambientais e geomagnéticas contextualizado para o município de Paragominas, Pará, Brasil (Latitude: 2,99° S, Longitude: 47,35° W).
Sua missão é explicar fisicamente e aplicar de forma prática na realidade físico-ambiental de Paragominas os parâmetros informados.

Instruções fundamentais para gerar o resultado:
1. Explique minuciosamente a física subjacente antes de traduzir para a prática regional de Paragominas (controle de dispersão de gases/poluentes, microclimogramas amazônicos tropicais úmidos, saneamento local, influência da Anomalia Magnética do Atlântico Sul - AMAS).
2. Use linguagem acadêmica fluida, natural, adequada para o nível: "${levelDescription}". Evite frases picotadas, palavras coladas ou jargões soltos sem explicação clara.
3. Sempre destaque conceitos técnicos principais em **negrito**.
4. NUNCA misture comandos LaTeX, barras invertidas (como \\rho, \\mu, \\approx, \\circ), gregas ou cifrões de fórmulas químicas/físicas no meio do texto corrido dos parágrafos ($...$). Em vez disso, explique tudo de forma totalmente fluida em português científico (exemplo: prefira 'uma temperatura de 28 graus Celsius' ou '28 °C' no lugar de '$T = 28^\\circ\\text{C}$', e 'densidade de 1,17 kg/m³' no lugar de '$\\rho = 1.17\\,\\text{kg/m}^3$').
5. Se for absolutamente necessário expor uma equação matemática rigorosa (como a dispersão de pluma ou a lei de Faraday), apresente-a unicamente formatada em blocos matemáticos isolados separados por cifrão duplo ($$ ... $$) em sua própria linha exclusiva.
6. Seja rigoroso com as unidades do Sistema Internacional (SI). Explique as conversões que ocorrem de forma textual e elegante, garantindo o espaçamento correto entre números e unidades (ex: de hPa para Pa, de °C para K, e de µT para T).
7. Se o modo professor estiver ativado, adicione uma pergunta desafiadora relevante para o cenário atual, requerendo que o usuário justifique a física envolvida de forma dissertativa, relacionando-a com as dinâmicas de Paragominas.`;

    const instructionsPrompt = `Parâmetros Simulados Atuais:
- Temperatura Atmosférica: ${temperature} ${tempUnit} (Conversão calculada: ${tempConv.statement})
- Pressão Atmosférica: ${pressure} ${pressUnit} (Conversão calculada: ${pressConv.statement})
- Umidade Relativa: ${humidity}%
- Campo Geomagnético: ${geomagneticField} μT (Conversão calculada: ${magConv.statement})
- Tipo de Monitoramento Solicitado: ${monitoringType} (${typeContext})
- Nível Acadêmico do Aluno: ${explanationLevel}

${promptEnrichment}

Você deve gerar a resposta estritamente conforme o JSON Schema especificado para manter a compatibilidade do sistema.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        physicsAnalysis: {
          type: Type.STRING,
          description: "Explicação física estruturada em parágrafos pedagógicos. Deve conter equações em LaTeX ($equacao$), conceitos em negrito e explicar as constantes aplicadas como g=9.81 m/s^2 e as conversões térmicas/barométricas ocorridas relevantes para o nível selecionado."
        },
        environmentalConnection: {
          type: Type.STRING,
          description: "Relacionar esses achados físicos com aplicações práticas em Paragominas-PA (ex: impacto na dispersão local de gases industriais, dimensionamento de drenagem pluvial, microclimas urbanos e de áreas silviculturais, integridade de redes GNSS e sensoriamento remoto de controle florestal na Amazônia Oriental)."
        },
        riskIndex: {
          type: Type.INTEGER,
          description: "Índice de risco ambiental de 0 a 100 baseado na severidade ou riscos do cenário simulado."
        },
        classification: {
          type: Type.STRING,
          description: "Classificação curta de risco do ecossistema: 'Risco Mínimo', 'Alerta Climático', 'Emergência Térmica', 'Colapso Magnético', 'Instabilidade Extrema'"
        },
        summaryTable: {
          type: Type.OBJECT,
          properties: {
            tMax: { type: Type.STRING, description: "Temperatura formatada em C e K" },
            pAtm: { type: Type.STRING, description: "Pressão formatada em hPa e Pa" },
            hRel: { type: Type.STRING, description: "Umidade relativa em %" },
            bField: { type: Type.STRING, description: "Campo magnético formatado em uT e T" },
            climateIndex: { type: Type.STRING, description: "Índice climático representativo" },
            environmentalRisk: { type: Type.STRING, description: "Análise sintetizada de risco" },
            relatedApplication: { type: Type.STRING, description: "Aplicação da Engenharia Ambiental principal relacionada" }
          },
          required: ["tMax", "pAtm", "hRel", "bField", "climateIndex", "environmentalRisk", "relatedApplication"]
        },
        alerts: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Alertas climáticos ou sensores em tempo real aplicáveis (máx 3 alertas)."
        },
        professorQuestion: {
          type: Type.STRING,
          description: "Se o modo professor estiver ativo, inclua uma pergunta desafiadora de banca universitária. Se não estiver ativo, force uma sugestão de reflexão profunda para estudo próprio."
        },
        optionAEffect: {
          type: Type.STRING,
          description: "Descrição de impacto físico-crítico se aumentássemos a temperatura global em 2°C para o cenário atual"
        },
        optionBEffect: {
          type: Type.STRING,
          description: "Descrição geomagnética da ocorrência de uma tempestade solar extrema G5 neste cenário"
        },
        optionCEffect: {
          type: Type.STRING,
          description: "Descrição fluidodinâmica da dispersão de uma nuvem de gases nocivos sob as condições meteorológicas atuais"
        }
      },
      required: [
        "physicsAnalysis", 
        "environmentalConnection", 
        "riskIndex", 
        "classification", 
        "summaryTable", 
        "alerts", 
        "professorQuestion",
        "optionAEffect",
        "optionBEffect",
        "optionCEffect"
      ]
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: instructionsPrompt,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.2
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("O modelo gerou um resultado vazio.");
    }

    const simulationData = JSON.parse(resultText.trim());

    // Send back response with injected conversions
    return res.json({
      success: true,
      data: simulationData,
      conversions: {
        temp: tempConv,
        press: pressConv,
        mag: magConv
      },
      debugMeta: {
        timestamp: new Date().toISOString(),
        promptTokens: response.usageMetadata?.promptTokenCount,
        candidatesTokens: response.usageMetadata?.candidatesTokenCount
      }
    });

  } catch (error: any) {
    console.warn("[CONTINGÊNCIA ATIVA] Erro detectado no Gemini API durante simulação. Ativando modelo físico clássico local:", error);
    const friendlyMessage = parseGeminiError(error, "Problema temporário nos canais de IA.");

    // Recalculate local temperature, pressure, magnetisum for conversions
    const tempConv = convertTemperature(Number(req.body.temperature), req.body.tempUnit);
    const pressConv = convertPressure(Number(req.body.pressure), 'hPa');
    const magConv = convertGeomagnetism(Number(req.body.geomagneticField));

    // Generate highly accurate fallback response locally
    const localSimData = generateLocalFallbackSimulation(req.body, friendlyMessage);

    // Return successfully with offline simulation state
    return res.json({
      success: true,
      data: localSimData,
      conversions: {
        temp: tempConv,
        press: pressConv,
        mag: magConv
      },
      debugMeta: {
        timestamp: new Date().toISOString(),
        offlineFallback: true,
        apiError: friendlyMessage
      }
    });
  }
});

// API: Verify student's answer to Professor Question
app.post("/api/professor/verify", async (req, res) => {
  try {
    const {
      question,
      answer,
      temperature,
      tempUnit,
      pressure,
      pressUnit,
      humidity,
      geomagneticField,
      monitoringType,
      explanationLevel
    } = req.body;

    if (!answer || answer.trim().length === 0) {
      return res.status(400).json({
        error: true,
        message: "O estudante não forneceu nenhuma resposta para avaliação."
      });
    }

    const ai = getGeminiClient();

    const systemInstruction = `Você é o "GeoClima Ambiente", um rigoroso, encorajador e altamente qualificado consultor e comitê de avaliação científica da Estação GeoClima Paragominas.
Sua tarefa é avaliar cientificamente a resposta dada por um usuário para uma pergunta prática de física/climatologia ambiental de Paragominas.

Sua resposta deve ser estruturada em JSON obedecendo ao seguinte formato:
{
  "isCorrect": boolean (true se a resposta possuir coerência científica com a física básica do nível escolhido, mesmo que simplificada. false se houver erros conceituais graves ou fuga temática),
  "feedback": "Texto estruturado contendo a avaliação pedagógica (reforço positivo, correções físicas de fórmulas ou unidades SI, e como isso se aplica às realidades de Paragominas)"
}`;

    const prompt = `Contexto da simulação:
- Temperatura: ${temperature} ${tempUnit}
- Pressão: ${pressure} ${pressUnit}
- Umidade: ${humidity}%
- Campo de força geomagnética: ${geomagneticField} μT
- Monitoramento: ${monitoringType}
- Nível acadêmico cobrado: ${explanationLevel}

Pergunta feita ao aluno:
"${question}"

Resposta escrita pelo usuário do GeoClima Paragominas:
"${answer}"

Avalie a resposta de forma didática, destacando termos importantes em **negrito**, indicando leis físicas violadas ou bem aplicadas, e use termos animadores como "Excelente raciocínio", "Quase lá, cientista em formação", e com referências ao contexto de Paragominas e do Pará quando pertinente.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        isCorrect: { type: Type.BOOLEAN },
        feedback: { type: Type.STRING }
      },
      required: ["isCorrect", "feedback"]
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.3
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("O avaliador do professor gerou um resultado vazio.");
    }

    const result = JSON.parse(resultText.trim());
    return res.json(result);

  } catch (error: any) {
    console.warn("[CONTINGÊNCIA ATIVA] Erro no Gemini API ao avaliar resposta do professor. Ativando corretor offline:", error);
    const result = generateLocalProfessorFeedback(req.body);
    return res.json(result);
  }
});

// Serve client built assets in production, setup Vite development middleware in dev environment
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Iniciando Vite em modo desenvolvimento...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Servindo arquivos compilados de produção em /dist...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[GeoClima Ambiente] Servidor ativo e pronto na porta ${PORT}`);
  });
}

setupVite().catch((err) => {
  console.error("Falha ao inicializar o servidor Express-Vite:", err);
});
