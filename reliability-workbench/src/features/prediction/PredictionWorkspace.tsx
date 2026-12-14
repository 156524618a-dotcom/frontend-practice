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

  function persist(next: typeof record, title: string) {
    if (!savePrediction(project.id, next)) {
      message.error('本机存储不可用，保存失败，请重试');
      return false;
    }
    setRecord(next);
    message.success(`${title}已保存`);
    return true;
  }

  function saveMetrics(metrics: SystemMetrics, advance: boolean) {
    if (persist({ ...record, metrics }, '系统指标') && advance) setStep(1);
  }

  function savePlan(plan: PredictionPlan) {
    persist({ ...record, plan }, '预计方案');
  }

  return <section className="allocation-page prediction-page">
    <h1>可靠性预计</h1>
    <nav aria-label="可靠性预计步骤" className="prediction-steps">
      {steps.map((label, index) => <Button key={label} type={index === step ? 'primary' : 'default'}
        aria-current={index === step ? 'step' : undefined} disabled={index > 1 || (index === 1 && !record.metrics)}
        onClick={() => setStep(index)}><span className="prediction-step-number">{index + 1}</span>{label}</Button>)}
    </nav>
    <h2 className="prediction-page-heading">{steps[step]}</h2>
    <div hidden={step !== 0}><SystemMetricsForm project={project} saved={record.metrics} onSave={saveMetrics} /></div>
    {record.metrics && <div hidden={step !== 1}>
      <PredictionPlanForm metrics={record.metrics} saved={record.plan} onBack={() => setStep(0)} onSave={savePlan} />
    </div>}
  </section>;
}
