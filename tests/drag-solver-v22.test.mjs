import test from 'node:test';
import assert from 'node:assert/strict';
import {driveMechanism} from '../src/drag-solver.js';
const make=()=>({nodes:[],bars:[],gears:[],racks:[],mates:[],scissors:[],aligns:[],nodeLinks:[],pointLinks:[],pinLinks:[]});
const point=(id,x,y,fixed=false)=>({id,x,y,fixed,slider:null,follower:null,motor:null});
test('arrastar um ponto livre desloca o próprio ponto e não uma meta fantasma',()=>{
 const m=make(),n=point('n1',0,0);m.nodes.push(n);
 const result=driveMechanism(m,{kind:'node',id:'n1',x:75,y:40});
 assert.ok(result.ok,JSON.stringify(result));assert.ok(n.x>72&&n.y>37);
 assert.ok(result.moved>75);assert.ok(result.remaining<3);
});
test('arrastar ponta de barra de comprimento travado move a barra e preserva cota',()=>{
 const m=make(),a=point('n1',0,0,true),b=point('n2',140,0);m.nodes.push(a,b);
 m.bars.push({id:'b3',a:a.id,b:b.id,length:140,dimensionMode:'locked'});
 const result=driveMechanism(m,{kind:'node',id:b.id,x:130,y:60});
 assert.ok(result.ok,JSON.stringify(result));assert.ok(b.y>30,'o ponto real precisa mover');
 assert.ok(Math.abs(Math.hypot(b.x,b.y)-140)<.12,'barra deve permanecer rígida');
});
test('ponto fixo bloqueia sem fingir que o movimento aconteceu',()=>{
 const m=make(),a=point('n1',0,0,true);m.nodes.push(a);
 const result=driveMechanism(m,{kind:'node',id:a.id,x:90,y:90});
 assert.equal(result.ok,false);assert.equal(result.blocked,true);assert.equal(a.x,0);
});
test('destino inalcançável não aumenta comprimento da barra e permite voltar',()=>{
 const m=make(),a=point('n1',0,0,true),b=point('n2',100,0);m.nodes.push(a,b);m.bars.push({id:'b1',a:'n1',b:'n2',length:100,dimensionMode:'locked'});
 const r=driveMechanism(m,{kind:'node',id:b.id,x:180,y:90});
 assert.ok(r.ok||r.blocked);assert.ok(Math.abs(Math.hypot(b.x,b.y)-100)<.15);
 const second=driveMechanism(m,{kind:'node',id:b.id,x:85,y:35});
 assert.ok(second.ok||second.blocked);assert.ok(Math.abs(Math.hypot(b.x,b.y)-100)<.15);
});
test('pivô de barra intermediário também aciona a barra rígida',()=>{
 const m=make(),a=point('n1',0,0,true),b=point('n2',160,0),p=point('n3',64,0);
 p.follower={bar:'b1',ratio:.4};m.nodes.push(a,b,p);m.bars.push({id:'b1',a:'n1',b:'n2',length:160,dimensionMode:'locked'});
 const result=driveMechanism(m,{kind:'node',id:'n3',x:59,y:30});
 assert.ok(result.ok,JSON.stringify(result));assert.ok(p.y>10);
 assert.ok(Math.abs(Math.hypot(b.x,b.y)-160)<.15);
 assert.ok(Math.abs(p.x-b.x*.4)<.15&&Math.abs(p.y-b.y*.4)<.15);
});
