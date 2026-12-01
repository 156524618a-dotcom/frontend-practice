import { BASELINE_HOURS, type DemoModel } from '../data/demoModels';

export const ALLOCATION_UNITS = [
  { label: '分 (min)', value: 'minute' },
  { label: '小时 (h)', value: 'hour' },
  { label: '天 (d)', value: 'day' },
  { label: '年 (a)', value: 'year' },
  { label: '循环', value: 'cycle' },
  { label: '公里 (km)', value: 'kilometer' },
] as const;

export interface AllocationParameters {
  target: number;
  duration: number;
  unit: typeof ALLOCATION_UNITS[number]['value'];
}

export interface CostParameters {
  maximum: number | null;
  feasibility: number | null;
}

export type CostField = keyof CostParameters;

export function costFieldError(field: CostField, value: number | null, current?: number): string | undefined {
  if (field === 'feasibility') {
    if (value == null) return '请输入可行性';
    if (!Number.isInteger(value) || value < 1 || value > 9) return '须为 1～9 的整数';
    return;
  }
  if (value == null) return '请输入最大可达可靠度';
  if (!(value > 0 && value < 1)) return '须大于 0 且小于 1';
  if (current !== undefined && value < current) return '低于当前可靠度';
}

const hoursPerUnit = { minute: 1 / 60, hour: 1, day: 24, year: 365 * 24, cycle: null, kilometer: null };
const product = (values: number[]) => values.reduce((total, reliability) => total * reliability, 1);

export function isAllocationWeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

export function seriesBaseline(model: DemoModel, hours = BASELINE_HOURS) {
  const reliabilities = model.components.map(({ baseline }) => baseline ** (hours / BASELINE_HOURS));
  return {
    system: product(reliabilities),
    rows: model.components.map((component, index) => ({
      ...component, current: reliabilities[index],
      importance: product(reliabilities.filter((_, position) => position !== index)),
    })),
  };
}

type Baseline = ReturnType<typeof seriesBaseline>;

export interface AllocationResult {
  baseline: Baseline;
  targets: Map<string, number>;
  after: number;
}

export function missionBaseline(model: DemoModel, duration: number, unit: AllocationParameters['unit']): { baseline: Baseline } | { error: string } {
  const factor = hoursPerUnit[unit];
  if (factor === null) return { error: '该示例模型以时间为自变量，请选择分、小时、天或年。' };
  const baseline = seriesBaseline(model, duration * factor);
  if (!(baseline.system > 0) || baseline.rows.some(({ current }) => current >= 1)) {
    return { error: '任务时间超出本示例可展示的数值范围，请调整后重试。' };
  }
  return { baseline };
}

function summarize(baseline: Baseline, targets: Map<string, number>): AllocationResult {
  const after = product(baseline.rows.map(({ id, current }) => Math.max(current, targets.get(id) ?? current)));
  return { baseline, targets, after };
}

// 教学示例：串联、固定失效率。等分配给每个参与组件相同的份额。
export function runAllocation(
  model: DemoModel,
  input: AllocationParameters,
  participants: string[],
  weights?: Readonly<Record<string, number | null>>,
): AllocationResult | { error: string } {
  const shares = new Map<string, number>();
  for (const component of model.components) {
    if (!participants.includes(component.id)) continue;
    const weight = weights ? weights[component.id] : 1;
    if (!isAllocationWeight(weight)) return { error: '参与分配的组件权重必须是 1～10 的整数。' };
    shares.set(component.id, weight);
  }
  if (!shares.size) return { error: '请至少勾选一个参与分配的组件。' };

  const mission = missionBaseline(model, input.duration, input.unit);
  if ('error' in mission) return mission;
  const { baseline } = mission;

  const fixed = product(baseline.rows.filter(({ id }) => !shares.has(id)).map(({ current }) => current));
  if (input.target >= fixed) {
    return { error: '仅提升所选组件无法达到该系统目标，请增加参与组件或降低目标可靠度。' };
  }
  const totalWeight = [...shares.values()].reduce((total, weight) => total + weight, 0);
  // 按权重拆分对数失效预算，因此参与组件的目标乘积等于 input.target / fixed。
  const targets = new Map([...shares].map(([id, weight]) => [id, (input.target / fixed) ** (weight / totalWeight)]));
  return summarize(baseline, targets);
}

export function runCostAllocation(
  model: DemoModel,
  input: AllocationParameters,
  participants: string[],
  parameters: Readonly<Record<string, CostParameters>>,
): AllocationResult | { error: string } {
  if (!participants.length) return { error: '请至少勾选一个参与分配的组件。' };

  const mission = missionBaseline(model, input.duration, input.unit);
  if ('error' in mission) return mission;
  const { baseline } = mission;
  const limits = [];
  for (const row of baseline.rows) {
    if (!participants.includes(row.id)) continue;
    const { maximum = null, feasibility = null } = parameters[row.id] ?? {};
    if (maximum === null || feasibility === null || costFieldError('maximum', maximum, row.current) || costFieldError('feasibility', feasibility)) {
      return { error: '请修正参与分配组件的最大可达可靠度与可行性。' };
    }
    const logCurrent = Math.log(row.current);
    const capacity = Math.log(maximum) - logCurrent;
    limits.push({ id: row.id, current: row.current, maximum, feasibility, logCurrent, capacity });
  }
  if (!limits.length) return { error: '请至少勾选一个参与分配的组件。' };

  const ceiling = summarize(baseline, new Map(limits.map(({ id, maximum }) => [id, maximum])));
  const tolerance = ceiling.after * Number.EPSILON * 4;
  if (input.target > ceiling.after + tolerance) {
    return { error: `当前设置下系统最高可达可靠度为 ${ceiling.after.toFixed(4)}，低于目标。请调整上限、参与组件或系统目标。` };
  }
  if (input.target <= baseline.system) {
    return summarize(baseline, new Map(limits.map(({ id, current }) => [id, current])));
  }
  if (input.target >= ceiling.after) return ceiling;

  // 令 x = ln(组件目标 / 当前值)。按可行性分摊所需的 x，总成本为 Σ(x² / 可行性)。
  // 先处理最早达到上限的组件，余下的改进量继续按剩余组件的可行性比例分配。
  limits.sort((a, b) => a.capacity / a.feasibility - b.capacity / b.feasibility);
  let remaining = Math.log(input.target) - Math.log(baseline.system);
  let totalFeasibility = limits.reduce((sum, { feasibility }) => sum + feasibility, 0);
  const targets = new Map<string, number>();
  for (const { id, current, maximum, feasibility, logCurrent, capacity } of limits) {
    const lift = Math.min(capacity, remaining * feasibility / totalFeasibility);
    const target = lift === capacity ? maximum : Math.max(current, Math.min(maximum, Math.exp(logCurrent + lift)));
    targets.set(id, target);
    remaining = Math.max(0, remaining - lift);
    totalFeasibility -= feasibility;
  }
  return summarize(baseline, targets);
}
