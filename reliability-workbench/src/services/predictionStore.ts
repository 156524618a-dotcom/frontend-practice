import type { Entries, Item } from '../features/prediction/product';
interface Indicator {
  name: string;
  target: number;
  unit: string;
  lower?: number | null;
  condition?: string;
  source: string;
}

export interface SystemMetrics {
  owner: string;
  department?: string;
  productName: string;
  model: string;
  boundary: string;
  hours: number;
  environment: string;
  indicators: Indicator[];
}

export interface PredictionPlan {
  state: 'working' | 'nonworking' | 'lifetime';
  stage: string;
  standard: string;
  method: string;
  profile: { working: number; standby: number; storage: number };
}

interface PredictionRecord {
  metrics?: SystemMetrics;
  plan?: PredictionPlan;
  items?: Item[];
  entries?: Entries;
}

const key = (projectId: string) => `reliability-workbench.prediction.v1.${projectId}`;

export function loadPrediction(projectId: string): PredictionRecord {
  try {
    const data = JSON.parse(localStorage.getItem(key(projectId)) ?? '{}') as PredictionRecord | null;
    if (!data || typeof data !== 'object') return {};
    return {
      metrics: Array.isArray(data.metrics?.indicators) ? data.metrics : undefined,
      items: Array.isArray(data.items) && data.items[0]?.id === 'root' ? data.items : undefined,
      entries: data.entries,
      plan: data.plan?.profile ? data.plan : undefined,
    };
  } catch {
    return {};
  }
}

export function savePrediction(projectId: string, record: PredictionRecord): boolean {
  try {
    localStorage.setItem(key(projectId), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}
