import { Button, Form, Input, InputNumber } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { Project } from '../../domain/types';
import type { SystemMetrics } from '../../services/predictionStore';

const requiredText = (label: string) => ({ required: true, whitespace: true, message: `请输入${label}` });

export function SystemMetricsForm({ project, saved, onSave }: {
  project: Project;
  saved?: SystemMetrics;
  onSave: (data: SystemMetrics, advance: boolean) => void;
}) {
  const [form] = Form.useForm<SystemMetrics>();

  async function save(advance: boolean) {
    try {
      const values = await form.validateFields();
      onSave(values, advance);
    } catch (error) {
      const first = (error as { errorFields?: { name: (string | number)[] }[] }).errorFields?.[0];
      if (first) form.scrollToField(first.name, { focus: true });
      else throw error;
    }
  }

  return <Form name="system-metrics" form={form} layout="vertical" initialValues={saved ?? { indicators: [{}] }}
    onFinish={(values) => onSave(values, false)} scrollToFirstError={{ focus: true }}>
    <section className="prediction-card">
      <h3>项目信息</h3>
      <div className="prediction-grid">
        <Form.Item label="项目名称" htmlFor="prediction-project-name"><Input id="prediction-project-name" value={project.name} readOnly /></Form.Item>
        <Form.Item label="项目编号" htmlFor="prediction-project-code"><Input id="prediction-project-code" value={project.code} readOnly /></Form.Item>
        <Form.Item label="创建人" name="owner" rules={[requiredText('创建人')]}><Input aria-label="创建人" maxLength={60} /></Form.Item>
        <Form.Item label="所属部门" name="department"><Input maxLength={80} /></Form.Item>
        <Form.Item label="产品名称" name="productName" rules={[requiredText('产品名称')]}><Input aria-label="产品名称" maxLength={80} /></Form.Item>
        <Form.Item label="产品型号" name="model" rules={[requiredText('产品型号')]}><Input aria-label="产品型号" maxLength={80} /></Form.Item>
      </div>
    </section>
    <section className="prediction-card">
      <h3>系统指标与预计边界</h3>
      <div className="prediction-grid prediction-boundary">
        <Form.Item label="预计对象边界" name="boundary" rules={[requiredText('预计对象边界')]}>
          <Input.TextArea aria-label="预计对象边界" rows={2} maxLength={240} placeholder="例如：含整机元器件与内部线缆，不含外部测试设备" />
        </Form.Item>
        <Form.Item label="任务时间（h）" name="hours" rules={[{ required: true, type: 'number', min: Number.MIN_VALUE, message: '请输入大于 0 的任务时间' }]}>
          <InputNumber aria-label="任务时间（h）" controls={false} />
        </Form.Item>
        <Form.Item label="主要使用环境" name="environment" rules={[requiredText('主要使用环境')]}><Input aria-label="主要使用环境" maxLength={80} placeholder="例如：机载有人舱" /></Form.Item>
      </div>
    </section>
    <section className="prediction-card">
      <Form.List name="indicators" rules={[{ validator: (_, value: unknown[]) =>
        value?.length ? Promise.resolve() : Promise.reject(new Error('请至少添加一条指标')) }]}>
        {(fields, { add, remove }, { errors }) => <>
          <div className="prediction-card-heading"><h3>指标列表</h3><Button icon={<PlusOutlined />} onClick={() => add()}>添加指标</Button></div>
          <Form.ErrorList errors={errors} />
          <table className="prediction-metrics-table">
            <thead><tr><th>指标名称 *</th><th>要求值 *</th><th>单位 *</th><th>下限值</th><th>指标规定条件</th><th>来源 *</th><th>操作</th></tr></thead>
            <tbody>{fields.map(({ key, name }) => <tr key={key}>
              <td><Form.Item name={[name, 'name']} rules={[requiredText('指标名称')]}><Input aria-label={`指标名称 ${name + 1}`} placeholder="如 MTBF" maxLength={50} /></Form.Item></td>
              <td><Form.Item name={[name, 'target']} rules={[{ required: true, type: 'number', min: 0, message: '请输入非负数' }]}><InputNumber aria-label={`要求值 ${name + 1}`} controls={false} /></Form.Item></td>
              <td><Form.Item name={[name, 'unit']} rules={[requiredText('单位')]}><Input aria-label={`单位 ${name + 1}`} placeholder="如 h" maxLength={24} /></Form.Item></td>
              <td><Form.Item name={[name, 'lower']} dependencies={[[ 'indicators', name, 'target' ]]} rules={[{
                validator: (_, value?: number | null) => {
                  const target = form.getFieldValue(['indicators', name, 'target']);
                  return value == null || (value >= 0 && (typeof target !== 'number' || value <= target))
                    ? Promise.resolve() : Promise.reject(new Error('须介于 0 与要求值之间'));
                },
              }]}><InputNumber aria-label={`下限值 ${name + 1}`} controls={false} /></Form.Item></td>
              <td><Form.Item name={[name, 'condition']}><Input aria-label={`指标规定条件 ${name + 1}`} maxLength={100} /></Form.Item></td>
              <td><Form.Item name={[name, 'source']} rules={[requiredText('指标来源')]}><Input aria-label={`来源 ${name + 1}`} placeholder="如产品规范" maxLength={100} /></Form.Item></td>
              <td><Button type="text" danger icon={<DeleteOutlined />} aria-label={`删除指标 ${name + 1}`} onClick={() => remove(name)} /></td>
            </tr>)}</tbody>
          </table>
        </>}
      </Form.List>
    </section>
    <div className="prediction-actions"><Button htmlType="submit">保存系统指标</Button>
      <Button type="primary" onClick={() => void save(true)}>下一步：预计方案</Button></div>
  </Form>;
}
