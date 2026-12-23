import { useState } from 'react';
import { App, Button, Form, InputNumber, Popconfirm, Select, Table, Tag } from 'antd';
import type { SystemMetrics } from '../../services/predictionStore';
import { options, targets, type Entries, type Item, type Values } from './product';

const products = ['DC/DC电源A型','电源模块B型','控制器C型','转换器D型'];
const circuits = ['PWM控制A','PWM驱动电路','PWM控制B','PWM控制C'];
const grades = ['JAN','工业级','商规'];
const factors = ['功能修正','结构修正','环境修正','复杂度修正'];
const circuitFactors = ['质量修正','应力修正','环境修正','复杂度修正'];
const common = ['基础失效率','质量因子 πQ','环境因子 πE'];
const stressFields = ['工作温度（℃）','实际电压（V）','额定电压（V）','实际功率（W）','额定功率（W）'];

export function Parameters({items,method,metrics,entries,save,back}:{
  items:Item[];method:string;metrics:SystemMetrics;entries:Entries;save:(value:Entries)=>boolean;back:()=>void;
}) {
  const product = method==='相似产品法';
  const circuit = method==='相似电路法';
  const stress = method==='元器件应力分析法';
  const similar = product || circuit;
  const list = targets(items,method);
  const [filter,setFilter] = useState('');
  const [selected,select] = useState('');
  const rows = list.filter(x=>!filter || x.kind===filter);
  const row = rows.find(x=>x.id===selected) ?? rows[0];
  const [drafts,setDrafts] = useState<Record<string,Values>>({});
  const {message} = App.useApp();
  const choice = product?'相似产品':circuit?'参考电路':'质量等级';
  const choices = product?products:circuit?circuits:grades;
  const fields = product?['参考 MTBF（h）',...factors]:circuit?['参考失效率',...circuitFactors]:stress?[...common,...stressFields]:common;
  const defaults = product?[120000,.95,.9,1,1.15]:circuit?[1,.95,.9,1,1.12]:[.72,1.45,2.35,95,48,100,12,50];
  const initial = { [choice]:choices[0], ...Object.fromEntries(fields.map((f,i)=>[f,defaults[i]])) };
  const values = (x:Item):Values => drafts[x.id] ?? entries[x.id]?.values ?? initial;
  const v = values(row);
  function change(patch:Values) { setDrafts({...drafts,[row.id]:{...v,...patch}}); }
  function problem(data:Values) {
    for (const f of fields) {
      const n = data[f];
      const min = f===stressFields[0]?-273.15:[stressFields[1],stressFields[3]].includes(f)?0:Number.MIN_VALUE;
      if(typeof n!=='number' || n<min || n>1e10) return f+'超出范围或未填写';
    }
    if(stress && (Number(data[stressFields[1]])>Number(data[stressFields[2]]) ||
      Number(data[stressFields[3]])>Number(data[stressFields[4]]))) return '实际电压和功率不能超过对应额定值';
    return '';
  }
  // 界面演示模型。标准中的器件分类、应力曲线与任务剖面尚未接入。
  function rate(x:Item) {
    const a = fields.map(k=>Number(values(x)[k]));
    if(similar) return (product?1e6/a[0]:a[0])*a.slice(1).reduce((s,n)=>s*n,1)*x.qty;
    const load = stress?Math.exp((a[3]-25)/100)*(1+a[4]/a[5]+a[6]/a[7]):1;
    return a[0]*a[1]*a[2]*load*x.qty;
  }
  const valid = (x:Item)=>!problem(values(x)) && Number.isFinite(rate(x)) && rate(x)>0 && Number.isFinite(1e6/rate(x));
  const confirmed = (x:Item)=>!drafts[x.id] && entries[x.id]?.confirmed;
  const count = list.filter(confirmed).length;
  const total = list.reduce((s,x)=>s+rate(x),0);
  const error = problem(v) || (!valid(row)?'请检查数值范围':'');
  function commit(batch:boolean) {
    const next = {...entries};
    const remaining = {...drafts};
    for(const x of batch?rows:[row]) {
      const data = batch?{...values(x),[choice]:v[choice],[common[1]]:v[common[1]],[common[2]]:v[common[2]]}:v;
      if(problem(data)) return message.error(x.name+'：'+problem(data));
      next[x.id]={values:data,confirmed:!batch};
      delete remaining[x.id];
    }
    if(save(next)) setDrafts(remaining);
  }
  const fmt = (n:number)=>n!==0 && (n<.0001 || n>1e9)?n.toExponential(3):Number(n.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
  return <>
    <div className="param-layout">
      <section className="prediction-card">
        <div className="prediction-card-heading"><h3>{product?'相似产品匹配':circuit?'电路模块清单':stress?'元器件数据清单':'元器件分类统计'}</h3><Tag color="blue">{method}</Tag></div>
        <div className="bom-tools">
          {!similar && <><Select aria-label="筛选器件类型" style={{width:145}} value={filter} onChange={setFilter}
            options={[{value:'',label:'全部器件类型'},...options([...new Set(list.map(x=>x.kind))])]}/>
            <Popconfirm title={'批量设置当前列表的 '+rows.length+' 项？'} description="统一质量等级、质量因子和环境因子，保存为待确认。" onConfirm={()=>commit(true)} okText="应用" cancelText="取消">
              <Button disabled={!!error}>批量设置</Button></Popconfirm></>}
          <span>已确认 {count} / {list.length}</span>
        </div>
        <Table rowKey="id" size="small" pagination={false} dataSource={rows} scroll={{x:380,y:380}}
          rowClassName={x=>x.id===row.id?'bom-active':''} onRow={x=>({onClick:()=>select(x.id)})}
          columns={[{title:similar?'预计对象':stress?'器件':'器件类别',dataIndex:'name'},
            {title:'数量',dataIndex:'qty',width:60},{title:choice,render:(_,x)=>values(x)[choice]},
            {title:'状态',width:90,render:(_,x)=>confirmed(x)?<Tag color="green">已确认</Tag>:<Tag color="orange">{drafts[x.id]?'未保存':'待确认'}</Tag>}]}/>
        <p className="bom-note">{metrics.environment} · 任务时间 {metrics.hours} h</p>
        {count===list.length && <p className="bom-total">全部已确认 · 系统失效率 {fmt(total)} / 10⁶ h · MTBF {fmt(1e6/total)} h</p>}
      </section>
      <section className="prediction-card">
        <h3>{row.name} · {similar?'修正参数':'标准参数'}</h3>
        <Form layout="vertical" className="param-fields">
          <Form.Item label={choice}><Select aria-label={choice} value={String(v[choice])} options={options(choices)} onChange={name=>{
            const i=choices.indexOf(name);
            change({[choice]:name,[fields[similar?0:1]]:(product?[120000,95000,103000,110000]:circuit?[1,.95,5.2,.98]:[1.45,2,3])[i]});
          }}/></Form.Item>
          {fields.map(f=><Form.Item key={f} label={f}><InputNumber aria-label={f} controls={false} value={v[f] as number|null} onChange={n=>change({[f]:n})}/></Form.Item>)}
        </Form>
        {error?<p role="alert" className="prediction-invalid">{error}</p>:<div className="param-results">
          <span>失效率（/10⁶ h）<b>{fmt(rate(row))}</b></span><span>MTBF（h）<b>{fmt(1e6/rate(row))}</b></span>
          <span>任务可靠度<b>{Math.exp(-rate(row)*metrics.hours/1e6).toFixed(6)}</b></span></div>}
        <p className="bom-note">示例参数 · 指标随输入更新，已计入数量。仅用于界面演示，未按 GJB 299D 核算。</p>
        <div className="prediction-actions"><Button disabled={!!error} type="primary" onClick={()=>commit(false)}>确认信息</Button></div>
      </section>
    </div>
    <div className="prediction-actions"><Button onClick={back}>上一步：产品结构</Button><Button disabled>下一步：结果与薄弱环节</Button></div>
  </>;
}