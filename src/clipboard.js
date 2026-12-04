/** KINÉTIKA V22 — cópia geométrica de peças e subconjuntos.
 * Todos os IDs internos são recriados; referências externas são descartadas.
 * Colagem conectada usa um único pivô já existente, sem soldar outras peças.
 */
const clone=v=>JSON.parse(JSON.stringify(v));
const key=(type,id)=>type+':'+id;
export function copyMechanism(model,selection=[]){
 const chosen=new Set(selection.filter(s=>s&&typeof s.id==='string').map(s=>key(s.type,s.id)));
 const nodes=new Set(),bars=new Set(),gears=new Set(),racks=new Set(),scissors=new Set();
 const includeBar=b=>{bars.add(b.id);nodes.add(b.a);nodes.add(b.b)};
 for(const part of selection){
  if(!part)continue;
  if(part.type==='node'||part.type==='guide')nodes.add(part.id);
  if(part.type==='bar'){const b=model.bars.find(x=>x.id===part.id);if(b)includeBar(b)}
  if(part.type==='gear'){const g=model.gears.find(x=>x.id===part.id);if(g){gears.add(g.id);nodes.add(g.node)}}
  if(part.type==='rack'){const r=model.racks.find(x=>x.id===part.id);if(r){racks.add(r.id);nodes.add(r.node)}}
  if(part.type==='scissor'){
   const g=(model.scissors||[]).find(x=>x.id===part.id);if(!g)continue;
   scissors.add(g.id);for(const id of [...g.topIds,...g.bottomIds,...g.centerIds])nodes.add(id);
  }
 }
 // Cópia de uma peça inclui seus pivôs internos, mas não assume todas as barras externas.
 for(const n of model.nodes){
  if(n.follower?.bar&&bars.has(n.follower.bar))nodes.add(n.id);
  if(n.follower?.gear&&gears.has(n.follower.gear))nodes.add(n.id);
  if(n.follower?.rack&&racks.has(n.follower.rack))nodes.add(n.id);
 }
 for(const b of model.bars)if(nodes.has(b.a)&&nodes.has(b.b))bars.add(b.id);
 const fragment={
  version:1,
  nodes:model.nodes.filter(x=>nodes.has(x.id)).map(clone),
  bars:model.bars.filter(x=>bars.has(x.id)).map(clone),
  gears:model.gears.filter(x=>gears.has(x.id)).map(clone),
  racks:model.racks.filter(x=>racks.has(x.id)).map(clone),
  scissors:(model.scissors||[]).filter(x=>scissors.has(x.id)).map(clone),
  mates:(model.mates||[]).filter(x=>gears.has(x.a)&&gears.has(x.b)).map(clone),
  aligns:(model.aligns||[]).filter(x=>nodes.has(x.a)&&nodes.has(x.b)).map(clone),
  nodeLinks:(model.nodeLinks||[]).filter(x=>nodes.has(x.a)&&nodes.has(x.b)).map(clone),
  pointLinks:(model.pointLinks||[]).filter(x=>racks.has(x.rackId)&&nodes.has(x.nodeId)).map(clone),
  pinLinks:(model.pinLinks||[]).filter(x=>racks.has(x.rackId)&&scissors.has(x.scissorId)).map(clone)
 };
 if(!fragment.nodes.length)return null;
 fragment.anchorId=fragment.bars[0]?.a||fragment.nodes[0].id;
 fragment.label=selection.length>1?selection.length+' elementos':'1 elemento';
 return fragment;
}
export function pasteMechanism(model,fragment,options={}){
 if(!fragment||fragment.version!==1||!Array.isArray(fragment.nodes)||!fragment.nodes.length)throw Error('Nenhuma montagem copiada.');
 const linked=options.linkNodeId?model.nodes.find(n=>n.id===options.linkNodeId):null;
 if(options.linkNodeId&&!linked)throw Error('Selecione um pivô existente para colar conectado.');
 const source=fragment.nodes.find(n=>n.id===fragment.anchorId)||fragment.nodes[0];
 const dx=linked?linked.x-source.x:(Number(options.dx)||0);
 const dy=linked?linked.y-source.y:(Number(options.dy)||0);
 const groups=[['nodes','n'],['bars','b'],['gears','g'],['racks','r'],['scissors','p'],['mates','m'],['aligns','a'],['nodeLinks','j'],['pointLinks','j'],['pinLinks','j']];
 for(const [name] of groups)if(!Array.isArray(model[name]))model[name]=[];
 const idMap=new Map(),ids=new Set(groups.flatMap(([name])=>model[name].map(x=>x.id)));
 const getId=prefix=>{let id;do{id=prefix+(model.next++)}while(ids.has(id));ids.add(id);return id};
 if(linked)idMap.set(source.id,linked.id);
 for(const [name,prefix] of groups)for(const item of fragment[name]||[]){
  if(name==='nodes'&&linked&&item.id===source.id)continue;
  idMap.set(item.id,getId(prefix));
 }
 const translate=n=>{
  n.x+=dx;n.y+=dy;
  if(n.slider){n.slider.ox+=dx;n.slider.oy+=dy}
  if(n.follower){
   const owner=n.follower.bar||n.follower.gear||n.follower.rack;
   if(!idMap.has(owner))n.follower=null;
   else if(n.follower.bar)n.follower.bar=idMap.get(owner);
   else if(n.follower.gear)n.follower.gear=idMap.get(owner);
   else if(n.follower.rack)n.follower.rack=idMap.get(owner);
  }
  if(linked&&(fragment.bars?.length===1)&&fragment.nodes.length<=2)n.fixed=false;
  return n;
 };
 const created={nodes:[],bars:[],gears:[],racks:[],scissors:[]};
 const copyList=(name,remap,transform=()=>{})=>{
  for(const data of fragment[name]||[]){
   if(name==='nodes'&&linked&&data.id===source.id)continue;
   const item=clone(data),old=item.id;item.id=idMap.get(old);
   if(!item.id)throw Error('Falha ao recriar identificadores de colagem.');
   remap(item);transform(item);model[name].push(item);
   if(created[name])created[name].push(item.id);
  }
 };
 const m=id=>idMap.get(id);
 copyList('nodes',()=>{},translate);
 copyList('bars',b=>{b.a=m(b.a);b.b=m(b.b)});
 copyList('gears',g=>{g.node=m(g.node)});
 copyList('racks',r=>{r.node=m(r.node);r.gearId=r.gearId?m(r.gearId)||null:null});
 copyList('scissors',s=>{
  s.topIds=s.topIds.map(m);s.bottomIds=s.bottomIds.map(m);s.centerIds=s.centerIds.map(m);s.driveId=m(s.driveId);
 },s=>{s.x+=dx;s.y+=dy});
 copyList('mates',v=>{v.a=m(v.a);v.b=m(v.b)});
 copyList('aligns',v=>{v.a=m(v.a);v.b=m(v.b)});
 copyList('nodeLinks',v=>{v.a=m(v.a);v.b=m(v.b)});
 copyList('pointLinks',v=>{v.nodeId=m(v.nodeId);v.rackId=m(v.rackId)});
 copyList('pinLinks',v=>{v.rackId=m(v.rackId);v.scissorId=m(v.scissorId)});
 if(model.bars.some(b=>!model.nodes.some(n=>n.id===b.a)||!model.nodes.some(n=>n.id===b.b)))throw Error('Referências inválidas após colagem.');
 const selected=created.bars.length?{type:'bar',id:created.bars[0]}:
  created.scissors.length?{type:'scissor',id:created.scissors[0]}:
  created.gears.length?{type:'gear',id:created.gears[0]}:
  created.racks.length?{type:'rack',id:created.racks[0]}:{type:'node',id:created.nodes[0]||linked?.id};
 return {created,selected,linked:!!linked,offset:{dx,dy},anchorId:m(source.id)};
}
