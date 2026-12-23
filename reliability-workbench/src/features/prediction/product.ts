export interface Item {
  id: string;
  parent: string;
  name: string;
  kind: string;
  qty: number;
}
export type Values = Record<string, number | string | null>;
export type Entries = Record<string, { values: Values; confirmed: boolean }>;
export const types = ['电阻器','电容器','集成电路','晶体管','变压器','连接器','继电器','二极管','其他'];
export const options = (list: string[]) => list.map(value => ({ value, label: value }));

export function sample(name: string): Item[] {
  return [
    ['root','',name,'系统',1],
    ['a','root','输入保护模块','模块',1],
    ['rv','a','压敏电阻 RV1','电阻器',1],
    ['c1','a','输入滤波电容 C1-C2','电容器',2],
    ['b','root','功率变换模块','模块',1],
    ['u','b','PWM控制器 U1','集成电路',1],
    ['q','b','MOSFET Q1-Q2','晶体管',2],
    ['t','b','高频变压器 T1','变压器',1],
    ['c','root','输出滤波模块','模块',1],
    ['c3','c','输出电容 C3-C4','电容器',2],
    ['d','root','控制与反馈模块','模块',1],
  ].map(([id,parent,name,kind,qty]) => ({id,parent,name,kind,qty})) as Item[];
}

export function parseBom(text: string, name: string) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.shift() !== '模块,模块数量,器件,类型,数量' || !lines.length) throw Error('请使用模板并填写数据');
  const items = sample(name).slice(0,1);
  lines.forEach((line,i) => {
    const cells = line.split(',').map(s => s.trim());
    const [mod,n,part,kind,q] = cells;
    let parent = items.find(x => x.kind === '模块' && x.name === mod);
    if (cells.length !== 5 || !mod || !part || !types.includes(kind) ||
      ![n,q].every(v => /^[1-9]\d{0,4}$/.test(v)) || (parent && parent.qty !== +n))
      throw Error('第 ' + (i+2) + ' 行有误，请检查名称、类型和数量，同名模块数量须一致');
    if (!parent) {
      parent = {id:'m'+i,parent:'root',name:mod,kind:'模块',qty:+n};
      items.push(parent);
    }
    items.push({id:'p'+i,parent:parent.id,name:part,kind,qty:+q});
  });
  return items;
}

export function targetKey(x: Item, method: string) {
  if (method === '相似产品法') return 'root';
  if (method === '相似电路法') return x.kind === '模块' ? x.id : x.parent;
  return method === '元器件计数法' ? x.kind : x.id;
}

export function targets(items: Item[], method: string) {
  if (method === '相似产品法') return items.slice(0,1);
  const modules = items.filter(x => x.kind === '模块');
  if (method === '相似电路法') return modules;
  const parts = items.filter(x => types.includes(x.kind)).map(x => ({
    ...x, qty: x.qty * (modules.find(m => m.id === x.parent)?.qty ?? 1),
  }));
  if (method !== '元器件计数法') return parts;
  const groups = new Map<string, Item>();
  for (const p of parts) groups.set(p.kind, {...p,id:p.kind,name:p.kind,qty:p.qty+(groups.get(p.kind)?.qty ?? 0)});
  return Array.from(groups.values());
}