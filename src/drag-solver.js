/** V22 · Arraste cinemático contínuo.
 * A posição do cursor é uma meta, não um ponto visual independente.
 * Toda atualização aceita exclusivamente posições fisicamente resolvidas.
 */
import {solveConstraints} from './solver.js';
const hypot=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const snap=m=>({
 nodes:(m.nodes||[]).map(n=>({id:n.id,x:n.x,y:n.y})),
 gears:(m.gears||[]).map(g=>({id:g.id,angle:g.angle,baseAngle:g.baseAngle})),
 scissors:(m.scissors||[]).map(s=>({id:s.id,x:s.x,y:s.y,height:s.height,angle:s.angle}))
});
const restore=(m,s)=>{
 const nodes=new Map(s.nodes.map(n=>[n.id,n])),gears=new Map(s.gears.map(g=>[g.id,g])),groups=new Map(s.scissors.map(g=>[g.id,g]));
 for(const n of m.nodes||[]){const v=nodes.get(n.id);if(v){n.x=v.x;n.y=v.y}}
 for(const g of m.gears||[]){const v=gears.get(g.id);if(v){g.angle=v.angle;g.baseAngle=v.baseAngle}}
 for(const g of m.scissors||[]){const v=groups.get(g.id);if(v){g.x=v.x;g.y=v.y;g.height=v.height;g.angle=v.angle}}
};
export function driveMechanism(model,request,options={}){
 const gear=request.kind==='gear'?(model.gears||[]).find(g=>g.id===request.id):null;
 const pivot=request.kind==='node'?(model.nodes||[]).find(n=>n.id===request.id):null;
 if(!gear&&!pivot)return {ok:false,blocked:true,reason:'Ponto ou roda inexistente.'};
 if(pivot?.fixed)return {ok:false,blocked:true,reason:'Apoio fixo: use Mover (G) para reposicionar o conjunto.'};
 const key=gear?gear.id+'.angle':pivot.id;
 const start=gear?{angle:gear.angle}:{x:pivot.x,y:pivot.y};
 const target=gear?{angle:Number(request.angle)}:{x:Number(request.x),y:Number(request.y)};
 if(Object.values(target).some(n=>!Number.isFinite(n)))return {ok:false,blocked:true,reason:'Meta inválida.'};
 const desiredDist=gear?Math.abs(target.angle-start.angle):hypot(start,target);
 if(desiredDist<1e-6)return {ok:true,moved:0,remaining:0,limitReached:false,blocked:false,maxResidual:0};
 const original=snap(model),pins=options.pins||new Map(),weights=options.weights||[.65,.24];
 let accepted=null;
 const attempt=(t,weight,iterations=22)=>{
  const goals=gear?new Map([[key,t.angle]]):new Map([[key+'.x',t.x],[key+'.y',t.y]]);
  return solveConstraints(model,{pins,goals,goalWeight:weight,iterations,maxVariables:240,goalTolerance:.7,acceptResidual:.12,strict:true,damping:1e-6});
 };
 for(const weight of weights){
  restore(model,original);
  const r=attempt(target,weight,28);
  if(r.ok){accepted=r;break}
 }
 // Caso a meta salte para além do curso, aproximar gradualmente a partir da
 // última posição real, sem ficar revertendo a montagem em todos os eventos.
 if(!accepted){
  for(const fraction of [.6,.3,.12,.045]){
   const partial=gear?{angle:start.angle+(target.angle-start.angle)*fraction}:
    {x:start.x+(target.x-start.x)*fraction,y:start.y+(target.y-start.y)*fraction};
   restore(model,original);
   const r=attempt(partial,.45,28);
   if(r.ok){accepted=r;break}
  }
 }
 if(!accepted){restore(model,original);return {ok:false,blocked:true,reason:'Limite geométrico ou mecanismo sem mobilidade nesta direção.',moved:0,remaining:desiredDist,limitReached:true,maxResidual:0}}
 // O primeiro passo pode ser válido mas insuficiente (Newton parou antes de
 // acompanhar a meta). Refinar a PARTIR da nova posição, até que o ponto
 // físico pare de avançar. Não confundir resíduo baixo com arraste concluído.
 const current=()=>gear?{angle:gear.angle}:{x:pivot.x,y:pivot.y};
 const distanceToGoal=()=>gear?Math.abs(gear.angle-target.angle):hypot(pivot,target);
 const passes=(model.nodes?.length||0)>55?2:(model.nodes?.length||0)>25?3:7;
 let lastDistance=distanceToGoal();
 for(let i=0;i<passes&&lastDistance>(gear?.025:1.5);i++){
  const checkpoint=snap(model);
  const next=attempt(target,.85,20);
  if(!next.ok){restore(model,checkpoint);break}
  const distance=distanceToGoal();
  if(lastDistance-distance<.08){restore(model,checkpoint);break}
  accepted=next;
  lastDistance=distance;
 }
 const real=current();
 const moved=gear?Math.abs(real.angle-start.angle):hypot(start,real);
 const remaining=gear?Math.abs(real.angle-target.angle):hypot(real,target);
 return {ok:true,blocked:moved<.06&&remaining>1,reason:moved<.06?'O conjunto está restringido nesta direção.':'',moved,remaining,
  limitReached:remaining>(gear?.02:2),maxResidual:accepted.maxResidual,iterations:accepted.iterations};
}
