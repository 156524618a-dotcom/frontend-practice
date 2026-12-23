import { Button, Form, InputNumber, Radio, Select, Tag } from 'antd';
import type { PredictionPlan, SystemMetrics } from '../../services/predictionStore';
import { useState } from 'react';

const stages = ['可行性阶段', '初步设计阶段', '详细设计阶段'];
const methods = [
  ['相似产品法', '利用已有相似产品的结果进行类比。'],
  ['相似电路法', '利用已有相似电路的结果进行类比。'],
  ['元器件计数法', '按器件种类、数量、质量等级和环境预计。'],
  ['元器件应力分析法', '逐个器件录入温度、电压、功率等应力。'],
];
const phases = [
  { key: 'working', name: '工作', condition: '通电工作' },
  { key: 'standby', name: '待机', condition: '低功耗或间歇工作' },
  { key: 'storage', name: '贮存', condition: '断电非工作' },
] as const;
const defaults: PredictionPlan = {
  state: 'lifetime', stage: '初步设计阶段', standard: 'GJB 299D', method: '元器件计数法',
  profile: { working: 25, standby: 15, storage: 60 },
};

export function PredictionPlanForm({ metrics, saved, onBack, onNext, onSave }: {
  metrics: SystemMetrics;
  saved?: PredictionPlan;
  onNext: () => void;
  onBack: () => void;
  onSave: (plan: PredictionPlan) => void;
}) {
  const [form] = Form.useForm<PredictionPlan>();
  const [dirty,setDirty] = useState(false);
  const state = Form.useWatch('state', form);
  const profile: Partial<PredictionPlan['profile']> | undefined = Form.useWatch('profile', form);
  const total = phases.reduce((sum, phase) => sum + (profile?.[phase.key] ?? 0), 0);
  const [sumError, setSumError] = useState(false);

  function save(values: PredictionPlan) {
    if (values.state === 'lifetime' && Math.abs(total - 100) >= 1e-8) {
      setSumError(true);
      form.scrollToField(['profile', 'working'], { focus: true });
      return;
    }
    setDirty(false);
    onSave({ ...values, profile: form.getFieldValue('profile') ?? defaults.profile });
  }

  return <Form form={form} name="prediction-plan" layout="vertical" initialValues={saved ?? defaults}
    onValuesChange={() => { setSumError(false); setDirty(true); }} onFinish={save} scrollToFirstError={{ focus: true }}>
    <section className="prediction-card">
      <h3>预计对象</h3>
      <p className="prediction-product"><strong>{metrics.productName}</strong><span>{metrics.model} · {metrics.hours} h · {metrics.environment}</span></p>
      <div className="prediction-targets">{metrics.indicators.map((indicator, index) =>
        <Tag key={index} color="blue">{indicator.name} {indicator.target} {indicator.unit}</Tag>)}</div>
    </section>
    <section className="prediction-card">
      <h3>预计场景</h3>
      <div className="prediction-grid prediction-scenario">
        <Form.Item label="预计状态" name="state" rules={[{ required: true }]}>
          <Radio.Group aria-label="预计状态" options={[
            { label: '工作状态', value: 'working' },
            { label: '非工作状态', value: 'nonworking' },
            { label: '全寿命状态', value: 'lifetime' },
          ]} />
        </Form.Item>
        <Form.Item label="设计阶段" name="stage" rules={[{ required: true }]}>
          <Select options={stages.map((value) => ({ label: value, value }))} />
        </Form.Item>
        <Form.Item label="预计标准" name="standard" rules={[{ required: true }]}>
          <Select options={[{ value: 'GJB 299D', label: 'GJB 299D' }]} />
        </Form.Item>
      </div>
      <Form.Item label="预计方法" name="method" rules={[{ required: true }]}>
        <Radio.Group aria-label="预计方法" className="prediction-methods">
          {methods.map(([name, description]) => <Radio key={name} value={name}><strong>{name}</strong><small>{description}</small></Radio>)}
        </Radio.Group>
      </Form.Item>
    </section>
    {state === 'lifetime' && <section className="prediction-card">
      <div className="prediction-card-heading"><h3>全寿命任务剖面</h3>
        <span className={sumError ? 'prediction-invalid' : undefined} role="status">
          时间占比合计 {Number(total.toFixed(8))}%{sumError ? '，合计须为 100%' : ''}
        </span>
      </div>
      <table className="prediction-metrics-table prediction-profile">
        <thead><tr><th>阶段</th><th>状态</th><th>环境</th><th>时间占比（%）</th></tr></thead>
        <tbody>{phases.map((phase) => <tr key={phase.key}>
          <th scope="row">{phase.name}</th><td>{phase.condition}</td><td>{metrics.environment}</td>
          <td><Form.Item name={['profile', phase.key]} rules={[{
            required: true, type: 'number', min: 0, max: 100, message: '请输入 0～100 的数值',
          }]}><InputNumber controls={false} aria-label={`${phase.name}时间占比`} step={0.01} /></Form.Item></td>
        </tr>)}</tbody>
      </table>
    </section>}
    {saved && dirty && <p className="bom-note">更换预计方法并保存将清空原方法的参数。其他方案变更需重新确认参数。</p>}
    <div className="prediction-actions"><Button onClick={onBack}>上一步：系统指标</Button><Button type="primary" htmlType="submit">保存预计方案</Button><Button disabled={!saved || dirty} onClick={onNext}>下一步：产品结构</Button></div>
  </Form>;
}
