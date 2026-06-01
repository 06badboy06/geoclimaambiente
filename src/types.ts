export type MonitoringType = 'climatic' | 'geomagnetic' | 'air_quality' | 'integrated' | 'agriculture';
export type ExplanationLevel = 'basic' | 'technical' | 'university' | 'advanced_eng';
export type TempUnit = 'C' | 'K';
export type PressUnit = 'hPa' | 'Pa';

export interface SimulationParams {
  id: string;
  timestamp: string;
  temperature: number;
  tempUnit: TempUnit;
  pressure: number;
  pressUnit: PressUnit;
  humidity: number; // 0 - 100%
  geomagneticField: number; // μT
  monitoringType: MonitoringType;
  explanationLevel: ExplanationLevel;
  isProfessorMode: boolean;
}

export interface SummaryTableData {
  tMax: string;
  pAtm: string;
  hRel: string;
  bField: string;
  climateIndex: string;
  environmentalRisk: string;
  relatedApplication: string;
}

export interface SimulationResult {
  physicsAnalysis: string;
  environmentalConnection: string;
  riskIndex: number; // 0 - 100
  classification: string; // 'Normal', 'Atenção', 'Crítico', 'Colapso de Monitoramento'
  summaryTable: SummaryTableData;
  alerts: string[];
  professorQuestion?: string;
  optionAEffect?: string;
  optionBEffect?: string;
  optionCEffect?: string;
}

export interface SimulationHistoryEntry {
  id: string;
  timestamp: string;
  params: SimulationParams;
  result: SimulationResult;
}

export interface DebugLog {
  id: string;
  timestamp: string;
  type: 'info' | 'warning' | 'error' | 'api';
  message: string;
}

export interface ProfessorVerificationResult {
  isCorrect: boolean;
  feedback: string;
}
