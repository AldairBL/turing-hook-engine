import {init,finish,edit,decision} from './regla.mjs';
import assert from 'node:assert/strict';
const modes=['free','never','last','flag','receipt'];
function verdict(seq,mode) {
  let version=0,suite=0,state=init();
  const candidate=()=>({tree:String(version),suite:String(suite)});
  for (const symbol of seq) {
    switch (symbol) {
      case 'P':case 'F':state=finish(state,candidate(),symbol==='P');break;
      case 'E':version++;state=edit(state);break;
      case 'X':version++;break;
      case 'C':suite++;break;
      case 'R':state=JSON.parse(JSON.stringify(state));break;
      default:throw Error(symbol)
    }
  }
  return decision(mode,state,candidate());
}
const oracle=seq=>seq.replace(/R+$/,'').endsWith('P');
function* all(alpha,size) {
  if(size===0){yield '';return;}
  for (const prefix of all(alpha,size-1)) for (const symbol of alpha) yield prefix+symbol;
}
const probes={empty:['',false], green:['P',true], version:['PX',false], suite:['PC',false],
  changed:['PE',false], failed:['PF',false], restart:['PR',true], retry:['FP',true]};
for(const [what,[s,b]] of Object.entries(probes))assert.equal(verdict(s,'receipt'),b,'receipt-'+what);
assert.equal(verdict('PE','flag'),false,'flag-changed');
assert.equal(verdict('PR','flag'),true,'flag-restart');
assert.equal(verdict('PE','last'),true,'last-only');
assert.equal(verdict('PX','flag'),true,'unobserved');
const results=[];
for(const alphabet of ['EPFR','EPFRXC']) {
  const rows=modes.map(mode=>({alphabet,mode,total:0,valid:0,invalid:0,wrong_allow:0,wrong_deny:0,example_allow:null,example_deny:null}));
  for(let size=0;size<=6;size++)for(const seq of all(alphabet,size)){
    const valid=oracle(seq);
    for (const row of rows) {
      const yes=verdict(seq,row.mode);
      row.total++; if(valid) row.valid++;else row.invalid++;
      if(yes&&!valid){row.wrong_allow++;row.example_allow??=seq||'empty'}
      if(!yes&&valid){row.wrong_deny++;row.example_deny??=seq||'empty'}
    }
  }
  for (const row of rows) {
    assert.equal(row.total,(alphabet.length**7-1)/(alphabet.length-1),'nonempty census');
    if(row.mode==='receipt'||(row.mode==='flag' && alphabet.length===4)){
      assert.equal(row.wrong_allow+row.wrong_deny,0,'universal test '+row.mode);
    } else assert.ok(row.wrong_allow+row.wrong_deny>0,'missing counterexample');
  }
  results.push(...rows)
}
console.log(JSON.stringify({probes:12,depth:6,results},null,2))
