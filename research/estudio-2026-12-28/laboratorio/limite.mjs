// Small trace machine for distinguishing alerts, stops and external effects.
import assert from 'node:assert/strict';
const initial=()=>({used:0,seen:[],outcome:'open'});
function propose(state,limit,request) {
  if (state.outcome!=='open' || state.used>=limit) return false;
  state.used++;
  return true;
}
function finish(state,request,reply) {
  const observation=JSON.stringify([request,reply]);
  const repeated=state.seen.includes(observation);
  state.seen.push(observation);
  if(reply==='DONE')state.outcome='completed';
  return repeated;
}
function run({events,limit,hard=false,reload=0}){
  let s=initial();const log=[];
  for(let i=0;i<events.length;i++){
    if(i===reload && i>0)s=JSON.parse(JSON.stringify(s));
    const [request,reply]=events[i];
    if(!propose(s,limit,request)){s.outcome='paused';break}
    const repeated=finish(s,request,reply);
    log.push({step:s.used,request,reply,executed:reply!=='DENIED',repeated});
    if(s.outcome==='completed')break;
    if(repeated&&hard){s.outcome='stopped';break}
  }
  return {outcome:s.outcome,used:s.used,duplicates:log.filter(v=>v.repeated).length,
    effects:log.filter(v=>v.executed).length,log};
}
const poll=['read','WAIT'],retry=['run','FAIL'];
const samples=[
 ['espera_util',[poll,poll,['read','DONE']],4,0],
 ['fallo_estable',Array(6).fill(retry),4,2],
 ['alternancia',[poll,retry,poll,retry,poll],4,0],
 ['variacion',Array.from({length:5},(_,i)=>['op-'+i,'FAIL']),4,0],
 ['termina_en_limite',[poll,poll,poll,['read','DONE']],4,2],
 ['negadas',Array(5).fill(['submit','DENIED']),4,3],
 ['sin_cupo',[poll],0,0],
];
const rows=[];
for(const [id,events,limit,reload] of samples) for(const hard of [false,true]) {
  const row=run({events,limit,hard,reload});
  assert.ok(row.used<=limit,'budget-cap');
  rows.push({id,limit,reload,policy:hard?'stop':'alert',...row});
}
const get=(id,policy='alert')=>rows.find(v=>v.id===id&&v.policy===policy);
assert.equal(get('espera_util').outcome,'completed','legitimate-poll');
assert.equal(get('espera_util','stop').outcome,'stopped','false-stop');
assert.equal(get('fallo_estable').used,4,'persistent-budget');
assert.equal(get('fallo_estable').outcome,'paused','max-steps');
assert.equal(get('alternancia').duplicates,2,'alternation');
assert.equal(get('variacion').duplicates,0,'variation');
assert.equal(get('variacion').outcome,'paused','variation-cap');
assert.equal(get('negadas').effects,0,'denial-not-execution');
assert.equal(get('negadas').used,4,'denials-count');
assert.equal(get('termina_en_limite').outcome,'completed','inclusive-limit');
assert.equal(get('sin_cupo').used,0,'zero-limit');
console.log(JSON.stringify(rows,null,2))
