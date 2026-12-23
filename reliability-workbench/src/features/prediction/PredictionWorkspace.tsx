import './prediction.css';
import { Structure } from './Structure';
import { Parameters } from './Parameters';
import { sample, targets, type Item, type Entries } from './product';
import { useState } from 'react';
import { App, Button } from 'antd';
import type { Project } from '../../domain/types';
import { loadPrediction, savePrediction, type PredictionPlan, type SystemMetrics } from '../../services/predictionStore';
import { SystemMetricsForm } from './SystemMetricsForm';
import { PredictionPlanForm } from './PredictionPlanForm';

const steps = ['系统指标', '预计方案', '产品结构', '元器件参数', '结果与薄弱环节', '报告输出'];

export function PredictionWorkspace({ project }: { project: Project }) {
  const { message } = App.useApp();
  const [record, setRecord] = useState(() => loadPrediction(project.id));
  const [step, setStep] = useState(0);

  const items = record.items ?? sample(record.metrics?.productName ?? '');
  const method = record.plan?.method ?? '';
  const ready = !!record.plan && targets(items, method).length > 0;
  const [revision, reset] = useState(0);

  function update(next: typeof record, title: string) {
    const ok = persist(next, title);
    if (ok) reset(n => n+1);
    return ok;
  }

  function saveStructure(nodes: Item[]) {
    const entries: Entries = {};
    const sameProduct = nodes[0] === items[0];
    if (sameProduct) for (const x of targets(nodes, method)) {
      const prior = record.entries?.[x.id];
      if (prior && (method !== '元器件应力分析法' || items.find(y=>y.id===x.id)?.kind === x.kind))
        entries[x.id] = {...prior,confirmed:false};
    }
    return update({...record, items:nodes, entries}, '产品结构');
  }

  function persist(next: typeof record, title: string) {
    if (!savePrediction(project.id, next)) {
      message.error('本机存储不可用，保存失败，请重试');
      return false;
    }
    setRecord(next);
    message.success(`${title}已保存`);
    return true;
  }

  function pendingEntries(): Entries {
    return Object.fromEntries(Object.entries(record.entries ?? {}).map(([id, entry]) =>
      [id, {...entry, confirmed:false}]));
  }

  function saveMetrics(metrics: SystemMetrics, advance: boolean) {
    if (update({ ...record, metrics, items:[{...items[0],name:metrics.productName},...items.slice(1)],
      entries: JSON.stringify(metrics) === JSON.stringify(record.metrics) ? record.entries : pendingEntries() }, '系统指标') && advance) setStep(1);
  }

  function savePlan(plan: PredictionPlan) {
    update({ ...record, plan, entries: JSON.stringify(plan) === JSON.stringify(record.plan) ? record.entries : method === plan.method ? pendingEntries() : {} }, '预计方案');
  }

  return <section className="allocation-page prediction-page">
    <h1>可靠性预计</h1>
    <nav aria-label="可靠性预计步骤" className="prediction-steps">
      {steps.map((label, index) => <Button key={label} type={index === step ? 'primary' : 'default'}
        aria-current={index === step ? 'step' : undefined} disabled={index > 3 || (index === 3 && !ready) || (index === 2 && !record.plan) || (index === 1 && !record.metrics)}
        onClick={() => setStep(index)}><span className="prediction-step-number">{index + 1}</span>{label}</Button>)}
    </nav>
    <h2 className="prediction-page-heading">{steps[step]}</h2>
    <div hidden={step !== 0}><SystemMetricsForm project={project} saved={record.metrics} onSave={saveMetrics} /></div>
    {record.metrics && <div hidden={step !== 1}>
      <PredictionPlanForm metrics={record.metrics} saved={record.plan} onBack={() => setStep(0)} onSave={savePlan} onNext={()=>setStep(2)} />
    </div>}
    {record.metrics && record.plan && <div hidden={step!==2}>
      <Structure items={items} method={method} entries={record.entries ?? {}} save={saveStructure} go={setStep}/>
    </div>}
    {ready && record.metrics && <div hidden={step!==3}>
      <Parameters key={revision} items={items} metrics={record.metrics} method={method} entries={record.entries ?? {}}
        save={entries=>persist({...record,entries},'参数')} back={()=>setStep(2)}/>
    </div>}
  </section>;
}
