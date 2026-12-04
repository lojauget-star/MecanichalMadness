import test from 'node:test';
import assert from 'node:assert/strict';
import {copyMechanism,pasteMechanism} from '../src/clipboard.js';
import {solveConstraints} from '../src/solver.js';
const make=()=>({nodes:[],bars:[],gears:[],racks:[],mates:[],scissors:[],aligns:[],nodeLinks:[],pointLinks:[],pinLinks:[],next:10});
const addNode=(m,id,x,y,fixed=false)=>{const n={id,x,y,fixed,slider:null,follower:null,motor:null};m.nodes.push(n);return n};
const addBar=(m,id,a,b)=>{const p={id,a:a.id,b:b.id,length:Math.hypot(a.x-b.x,a.y-b.y),dimensionMode:'locked',motor:null};m.bars.push(p);return p};
test('Ctrl+C/Ctrl+V: copia uma barra com novos nós e comprimento idêntico',()=>{
 const m=make(),a=addNode(m,'n1',0,0,true),b=addNode(m,'n2',120,0),bar=addBar(m,'b3',a,b),f=copyMechanism(m,[{type:'bar',id:bar.id}]);
 const result=pasteMechanism(m,f,{dx:30,dy:60});
 assert.equal(m.bars.length,2);assert.equal(m.nodes.length,4);
 assert.equal(m.bars[1].length,120);
 assert.equal(m.bars[1].dimensionMode,'locked');
 assert.notEqual(m.bars[1].a,bar.a);
 assert.deepEqual([m.nodes[2].x,m.nodes[2].y],[30,60]);
 assert.ok(result.selected.id);
});
test('várias barras selecionadas preservam os vértices compartilhados e conexões internas',()=>{
 const m=make(),a=addNode(m,'n1',0,0),b=addNode(m,'n2',80,40),c=addNode(m,'n3',160,0);
 const l=addBar(m,'b1',a,b),r=addBar(m,'b2',b,c);
 const f=copyMechanism(m,[{type:'bar',id:l.id},{type:'bar',id:r.id}]);
 const ret=pasteMechanism(m,f,{dx:10,dy:50});
 const [l2,r2]=m.bars.slice(2);
 assert.equal(ret.created.nodes.length,3);assert.equal(ret.created.bars.length,2);
 assert.equal(l2.b,r2.a);assert.equal(l2.length,l.length);assert.equal(r2.length,r.length);
 assert.ok(solveConstraints(m,{strict:true,iterations:16}).ok);
});
test('colar conectado em um vértice existente cria prolongamento sem duplicar a junta',()=>{
 const m=make(),a=addNode(m,'n1',0,0,true),b=addNode(m,'n2',90,0),bar=addBar(m,'b1',a,b);
 const f=copyMechanism(m,[{type:'bar',id:bar.id}]);
 const ret=pasteMechanism(m,f,{linkNodeId:b.id});
 assert.equal(m.nodes.length,3);assert.equal(m.bars.length,2);
 assert.equal(m.bars[1].a,b.id);assert.equal(m.bars[1].length,90);
 assert.equal(m.bars[1].b!==b.id,true);
 assert.equal(m.nodes[2].fixed,false);
 assert.equal(m.nodes[2].x,180);
 assert.ok(ret.linked);
});
test('uma barra com pivô incorporado replica o seguidor sem referência ao original',()=>{
 const m=make(),a=addNode(m,'n1',0,0),b=addNode(m,'n2',160,0),source=addBar(m,'b1',a,b);
 m.nodes.push({id:'n5',x:40,y:0,fixed:false,slider:null,motor:null,follower:{bar:'b1',ratio:.25}});
 const f=copyMechanism(m,[{type:'bar',id:'b1'}]);
 const ret=pasteMechanism(m,f,{dx:100,dy:30});
 const follow=m.nodes.find(n=>n.id===ret.created.nodes[2]);
 assert.equal(follow.follower.bar,ret.created.bars[0]);
 assert.equal(follow.follower.ratio,.25);
 assert.ok(solveConstraints(m,{strict:true,iterations:15}).ok);
});
test('duas peças com junta interna reconstroem a junta apenas entre clones',()=>{
 const m=make(),a=addNode(m,'n1',0,0),b=addNode(m,'n2',50,0),c=addNode(m,'n3',100,0),d=addNode(m,'n4',140,30);
 addBar(m,'b1',a,b);addBar(m,'b2',c,d);
 m.nodeLinks.push({id:'j1',a:b.id,b:c.id});
 const f=copyMechanism(m,[{type:'bar',id:'b1'},{type:'bar',id:'b2'}]);
 const ret=pasteMechanism(m,f,{dx:50,dy:90});
 assert.equal(m.nodeLinks.length,2);
 assert.ok(ret.created.nodes.includes(m.nodeLinks[1].a)&&ret.created.nodes.includes(m.nodeLinks[1].b));
});
test('copiar ponto vinculado sem peça-mãe transforma em pivô independente',()=>{
 const m=make();m.nodes.push({id:'n1',x:100,y:40,fixed:false,slider:null,follower:{bar:'bEXTERNO',ratio:.25},motor:null});
 const f=copyMechanism(m,[{type:'node',id:'n1'}]);pasteMechanism(m,f,{dx:30,dy:30});
 assert.equal(m.nodes[1].follower,null);
});
test('colagem conectada recusa alvo inexistente sem modificar projeto',()=>{
 const m=make(),a=addNode(m,'n1',0,0),f=copyMechanism(m,[{type:'node',id:a.id}]),old=JSON.stringify(m);
 assert.throws(()=>pasteMechanism(m,f,{linkNodeId:'n404'}),/Selecione um pivô/);
 assert.equal(JSON.stringify(m),old);
});
