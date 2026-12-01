import { useState } from 'react';
import { Alert, Button, Checkbox, Form, InputNumber, Select, Table, Tag, type TableColumnsType } from 'antd';
import { CalculatorOutlined } from '@ant-design/icons';
import { BASELINE_HOURS, type DemoModel } from '../../data/demoModels';
import {
  ALLOCATION_UNITS, costFieldError, isAllocationWeight, missionBaseline, runAllocation, runCostAllocation, seriesBaseline,
  type AllocationParameters, type AllocationResult, type CostParameters,
} from '../../domain/allocation';

type ComponentRow = ReturnType<typeof seriesBaseline>['rows'][number];
type AllocationMethod = 'equal' | 'weighted' | 'cost';
type ComponentParameters = CostParameters & { weight: number | null };
type EditableField = keyof ComponentParameters;
const INITIAL_PARAMETERS: AllocationParameters = { target: 0.93, duration: BASELINE_HOURS, unit: 'hour' };
const METHODS = [
  { label: '等分配法', value: 'equal' },
  { label: '权重分配法', value: 'weighted' },
  { label: '成本最优分配法', value: 'cost' },
];
const FIELDS = {
  weight: { title: '权重', width: 122, step: 1 },
  maximum: { title: '最大可达可靠度', width: 150, step: 0.0001 },
  feasibility: { title: '可行性', width: 96, step: 1 },
};
const METHOD_FIELDS: Record<AllocationMethod, EditableField[]> = { equal: [], weighted: ['weight'], cost: ['maximum', 'feasibility'] };
const fieldId = (field: EditableField, id: string) => `allocation-${field}-${id}`;

export function AllocationWorkspace({ model }: { model: DemoModel }) {
  const [form] = Form.useForm<AllocationParameters>();
  const duration = Form.useWatch('duration', form);
  const unit = Form.useWatch('unit', form);
  const [method, setMethod] = useState<AllocationMethod>('equal');
  const [participants, setParticipants] = useState(() => model.components.map(({ id }) => id));
  const [componentParameters, setComponentParameters] = useState<Record<string, ComponentParameters>>(
    () => Object.fromEntries(model.components.map(({ id }) => [id, { weight: 1, maximum: 0.995, feasibility: 5 }])),
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<AllocationResult | null>(null);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = METHOD_FIELDS[method];
  const costMission = method === 'cost' && unit && Number.isFinite(duration) && duration > 0
    ? missionBaseline(model, duration, unit) : null;
  const costBaseline = costMission && 'baseline' in costMission ? costMission.baseline : undefined;
  const baseline = result?.baseline ?? costBaseline ?? seriesBaseline(model);

  function invalidateResult() {
    if (result) setStale(true);
    setResult(null);
    setError(null);
  }

  function changeParticipation(id: string, checked: boolean) {
    setParticipants((current) => checked ? [...current, id] : current.filter((item) => item !== id));
    invalidateResult();
  }

  function changeMethod(value: AllocationMethod) {
    setMethod(value);
    invalidateResult();
  }

  function fieldError(field: EditableField, id: string, current?: number) {
    const value = componentParameters[id][field];
    if (field !== 'weight') return costFieldError(field, value, current);
    if (value == null) return '请输入权重';
    if (!isAllocationWeight(value)) return '须为 1～10 的整数';
  }

  function calculate(values: AllocationParameters) {
    const mission = method === 'cost' ? missionBaseline(model, values.duration, values.unit) : null;
    if (mission && 'error' in mission) {
      setError(mission.error);
      return;
    }
    const rows = mission?.baseline.rows ?? baseline.rows;
    const invalid = rows.filter(({ id }) => participants.includes(id)).flatMap(({ id, current }) => fields
      .filter((field) => fieldError(field, id, current)).map((field) => fieldId(field, id)));
    if (invalid.length) {
      setTouched((previous) => ({ ...previous, ...Object.fromEntries(invalid.map((id) => [id, true])) }));
      setError(method === 'weighted' ? '请修正参与分配组件的权重后再计算。' : '请修正参与分配组件的最大可达可靠度与可行性。');
      document.getElementById(invalid[0])?.focus();
      return;
    }
    const weights = method === 'weighted' ? Object.fromEntries(Object.entries(componentParameters).map(([id, { weight }]) => [id, weight])) : undefined;
    const next = method === 'cost' ? runCostAllocation(model, values, participants, componentParameters)
      : runAllocation(model, values, participants, weights);
    if ('error' in next) {
      setError(next.error);
      return;
    }
    setError(null);
    setStale(false);
    setResult(next);
  }

  const editorColumns: TableColumnsType<ComponentRow> = fields.map((field) => ({
    title: FIELDS[field].title, key: field, width: FIELDS[field].width, align: 'center',
    render: (_, row) => {
      const active = participants.includes(row.id);
      const id = fieldId(field, row.id);
      const validationMessage = active && touched[id] ? fieldError(field, row.id, costBaseline ? row.current : undefined) : undefined;
      return <div className={`analysis-edit-field analysis-edit-${field}`}>
        <InputNumber<number> id={id} aria-label={`${FIELDS[field].title}：${row.name}`} aria-invalid={Boolean(validationMessage)}
          aria-describedby={validationMessage ? `${id}-error` : 'allocation-method-hint'}
          value={componentParameters[row.id][field]} disabled={!active} controls={false} step={FIELDS[field].step} size="small"
          status={validationMessage ? 'error' : undefined}
          onChange={(value) => {
            setComponentParameters((current) => ({ ...current, [row.id]: { ...current[row.id], [field]: value } }));
            invalidateResult();
          }}
          onBlur={() => setTouched((current) => current[id] ? current : { ...current, [id]: true })} />
        {validationMessage && <span id={`${id}-error`} className="analysis-edit-error">{validationMessage}</span>}
      </div>;
    },
  }));

  const columns: TableColumnsType<ComponentRow> = [
    { title: '参与', key: 'participates', width: 68, align: 'center', render: (_, row) =>
      <Checkbox aria-label={`参与分配：${row.name}`} checked={participants.includes(row.id)}
        onChange={(event) => changeParticipation(row.id, event.target.checked)} /> },
    { title: '块 / 组件', dataIndex: 'name' },
    { title: '当前可靠度', dataIndex: 'current', align: 'center', render: (value: number) => value.toFixed(4) },
    { title: '可靠度重要性', dataIndex: 'importance', align: 'center', render: (value: number) => value.toFixed(4) },
    ...editorColumns,
    { title: '目标可靠度', key: 'target', align: 'center', render: (_, row) =>
      result?.targets.get(row.id)?.toFixed(4) ?? '—' },
    { title: '状态', key: 'status', width: 106, align: 'center', render: (_, row) => {
      if (!participants.includes(row.id)) return '未参与';
      const target = result?.targets.get(row.id);
      if (target === undefined) return '—';
      return row.current < target ? <Tag color="orange">需提升</Tag> : <Tag color="green">无需提升</Tag>;
    } },
  ];

  return <section className="analysis-workspace" aria-label="分配分析工作区">
    <div className="analysis-panel-heading">
      <h2>分配参数</h2>
      <Tag color="blue">示例计算 · 串联模型</Tag>
    </div>
    <Form<AllocationParameters> form={form} className="analysis-fields" name="allocation" layout="vertical" initialValues={INITIAL_PARAMETERS}
      onValuesChange={invalidateResult} onFinish={calculate} scrollToFirstError={{ focus: true }}>
      <Form.Item label="分配方法" htmlFor="allocation-method">
        <Select<AllocationMethod> id="allocation-method" value={method} options={METHODS} onChange={changeMethod} />
      </Form.Item>
      <Form.Item name="target" label="目标可靠度" rules={[
        { required: true, message: '请输入目标可靠度' },
        { validator: async (_, value?: number) => {
          if (value != null && !(value > 0 && value < 1)) throw new Error('请输入大于 0 且小于 1 的值');
        } },
      ]}><InputNumber step={0.01} placeholder="0～1 之间" /></Form.Item>
      <Form.Item name="duration" label="任务时间" rules={[
        { required: true, message: '请输入任务时间' },
        { validator: async (_, value?: number) => {
          if (value != null && !(Number.isFinite(value) && value > 0)) throw new Error('请输入大于 0 的任务时间');
        } },
      ]}><InputNumber step={1} placeholder="请输入任务时间" /></Form.Item>
      <Form.Item name="unit" label="单位" rules={[{ required: true, message: '请选择单位' }]}>
        <Select options={ALLOCATION_UNITS.map((unit) => ({ ...unit }))} />
      </Form.Item>
      <Form.Item className="analysis-submit">
        <Button type="primary" htmlType="submit" icon={<CalculatorOutlined aria-hidden="true" />}>优化计算</Button>
      </Form.Item>
    </Form>
    {method === 'weighted' && <p id="allocation-method-hint" className="analysis-method-hint">
      参与组件的权重为 1～10 的整数。在本示例中，权重越大，可分担的失效份额越多，目标可靠度要求越宽松。
    </p>}
    {method === 'cost' && <p id="allocation-method-hint" className="analysis-method-hint">
      最大可达可靠度须在 0 与 1 之间，且不低于当前可靠度。可行性为 1～9 的整数，示例中数值越大，同等提升的成本越低。
    </p>}
    {error && <Alert className="analysis-feedback" type="error" title={error} showIcon />}
    {stale && !error && <Alert className="analysis-feedback" type="warning" title="参数已修改，请重新计算。" showIcon />}
    <div className="analysis-table">
      <Table<ComponentRow> rowKey="id" columns={columns} dataSource={baseline.rows} pagination={false} tableLayout="fixed" />
    </div>
    <div className="analysis-summary" aria-live="polite">
      <div><span>当前系统可靠度</span><output aria-label="当前系统可靠度">{baseline.system.toFixed(4)}</output></div>
      <div><span>分配后系统可靠度</span><output aria-label="分配后系统可靠度">{result ? result.after.toFixed(4) : '—'}</output></div>
      <span className="analysis-summary-note">{result ? '按本次输入参数计算' : costBaseline ? '按当前任务时间估算' : `当前值为模型基准（${BASELINE_HOURS} 小时）`}</span>
    </div>
    <p className="analysis-note">{method === 'cost'
      ? '演示成本模型在组件上限内分配改进量，使系统达到目标且示例总成本最低。未参与的组件保留当前值。'
      : '示例按串联结构和固定失效率计算。未参与的组件保留当前值，现有可靠度高于分配目标的组件维持原值。'}</p>
  </section>;
}
