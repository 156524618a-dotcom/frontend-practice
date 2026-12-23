import { App, Button, Form, Input, InputNumber, Popconfirm, Select, Table, Tag, Tree, Upload } from 'antd';
import { ApartmentOutlined, FolderOpenOutlined, BlockOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { options, parseBom, targetKey, targets, types, type Entries, type Item } from './product';

export function Structure({items, method, entries, save, go}: {
  items: Item[]; method: string; entries: Entries; save: (items: Item[]) => boolean; go: (n:number)=>void;
}) {
  const {modal,message} = App.useApp();
  const [id, select] = useState('root');
  const [adding, add] = useState('');
  const modules = items.filter(x=>x.kind==='模块');
  const children = (parent:string) => items.filter(x=>x.parent===parent);
  const rows = [items[0], ...modules.flatMap(m=>[m,...children(m.id)])];
  const current = rows.find(x=>x.id===id) ?? rows[0];
  const node = adding ? {id:'',name:'',qty:1,kind:adding,parent:adding==='模块'?'root':
    (current.kind==='模块'?current.id:current.parent || modules[0]?.id)} : current;
  const part = types.includes(node.kind);
  const root = node.kind==='系统';
  function pick(key:string) { select(key); add(''); }
  function submit(fields:Partial<Item>) {
    const value = {...node,...fields,name:fields.name!.trim(),id:node.id || crypto.randomUUID()};
    if (items.some(x=>x.id!==value.id && x.parent===value.parent && x.name===value.name))
      return message.warning('同一上级下已有此名称');
    if(save(adding?[...items,value]:items.map(x=>x.id===id?value:x))) pick(value.id);
  }
  async function importFile(file:File) {
    try {
      const data = parseBom(await file.text(),items[0].name);
      modal.confirm({title:'导入 '+(data.length-1)+' 个节点？',content:'这将替换现有结构并清空参数。',okText:'替换',cancelText:'取消',
        onOk:()=>{if(save(data)) pick('root');}});
    } catch(e) { message.error((e as Error).message); }
    return false;
  }
  const next = targets(items,method).length>0;
  return <>
    <div className="bom-layout">
      <section className="prediction-card">
        <h3>产品树</h3>
        <div className="bom-tools">
          <Button size="small" onClick={()=>add('模块')}>＋模块</Button>
          <Button size="small" disabled={!modules.length} onClick={()=>add(types[0])}>＋元器件</Button>
          <Popconfirm title="删除当前节点及下级节点？" description="相关参数将清除。" okText="删除" cancelText="取消"
            onConfirm={()=>{if(save(items.filter(x=>x.id!==id && x.parent!==id))) pick(current.parent);}}>
            <Button size="small" danger disabled={!!adding || root}>删除</Button>
          </Popconfirm>
        </div>
        <Tree blockNode showIcon defaultExpandAll selectedKeys={[id]} onSelect={(_,info)=>pick(String(info.node.key))}
          treeData={[{title:items[0].name,key:'root',icon:<ApartmentOutlined/>,children:modules.map(m=>({
            title:m.name,key:m.id,icon:<FolderOpenOutlined/>,children:children(m.id).map(x=>({title:x.name,key:x.id,icon:<BlockOutlined/>}))
          }))}]}/>
      </section>
      <section className="prediction-card">
        <div className="prediction-card-heading"><h3>产品层次与 BOM 明细</h3>
          <div className="bom-tools"><a download="产品结构.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF模块,模块数量,器件,类型,数量\n输入保护模块,1,压敏电阻 RV1,电阻器,1')}>下载模板</a>
            <Upload accept=".csv" showUploadList={false} beforeUpload={importFile}><Button size="small">导入产品数据</Button></Upload></div></div>
        <Table size="small" rowKey="id" pagination={false} dataSource={rows} scroll={{x:500,y:430}}
          rowClassName={x=>x.id===id?'bom-active':''} onRow={x=>({onClick:()=>pick(x.id)})}
          columns={[
            {title:'层级',width:50,render:(_,x)=>!x.parent?0:x.parent==='root'?1:2},
            {title:'名称',dataIndex:'name'}, {title:'类型',dataIndex:'kind',width:78},
            {title:'父级模块',render:(_,x)=>items.find(y=>y.id===x.parent)?.name ?? '—'},
            {title:'数量',dataIndex:'qty',width:55},
            {title:'属性状态',width:90,render:(_,x)=>!types.includes(x.kind)?'—':
              entries[targetKey(x,method)]?.confirmed?<Tag color="green">已确认</Tag>:<Tag color="orange">待补充</Tag>},
          ]}/>
        <p className="bom-note">{modules.length} 个模块 · 共 {targets(items,'元器件应力分析法').reduce((s,x)=>s+x.qty,0)} 件元器件（含模块倍数）</p>
      </section>
      <section className="prediction-card">
        <h3>{adding?'新增'+(part?'元器件':'模块'):'当前节点属性'}</h3>
        <Form layout="vertical" key={id+adding+node.name} initialValues={node} onFinish={submit}>
          <Form.Item name="name" label="名称" rules={[{required:true,whitespace:true,message:'请填写名称'}]}><Input disabled={root} maxLength={60}/></Form.Item>
          <Form.Item name="kind" label="节点类型">{part?<Select options={options(types)}/>:<Input disabled/>}</Form.Item>
          <Form.Item name="qty" label="数量" rules={[{type:'integer',min:1,max:99999,required:true,message:'请输入 1～99999 的整数'}]}><InputNumber disabled={root}/></Form.Item>
          <Form.Item name="parent" label="上级节点"><Select disabled={!part} options={root?[{value:'',label:'无'}]:(part?modules:[items[0]]).map(x=>({value:x.id,label:x.name}))}/></Form.Item>
          {root?<Button block onClick={()=>go(0)}>在系统指标中修改名称</Button>:<Button block type="primary" htmlType="submit">保存节点属性</Button>}
          {adding && <Button block type="text" onClick={()=>add('')}>取消新增</Button>}
        </Form>
        <p className="bom-note">结构变更后需重新确认参数。</p>
      </section>
    </div>
    <div className="prediction-actions">{!next && '请先添加预计对象'}<Button onClick={()=>go(1)}>上一步：预计方案</Button>
      <Button disabled={!next || !!adding} type="primary" onClick={()=>go(3)}>下一步：元器件参数</Button></div>
  </>;
}