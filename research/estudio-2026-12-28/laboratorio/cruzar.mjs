// Independent check of the primary result, using only local copies of public traces.
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const directory = fileURLToPath(new URL('../resultados/externo/',import.meta.url));
const root=process.argv[2];
const series=JSON.parse(read(join(directory,'series.json'))).series;
const codes=read(join(directory,'igualdades.jsonl'),'utf8').trim().split('\n').map(x=>JSON.parse(x));
const table=read(join(directory,'trayectorias.csv'),'utf8').trim().split('\n').slice(1);
assert.equal(table.length,codes.length);
const totals=[0,0,0,0,0,0];
for (const s of series) {
  const folder=join(root,s.entry);
  const res=JSON.parse(read(join(folder,'results.json'))).resolved;
  for (const r of codes.filter(x=>x.series===s.series)) {
    const buf=read(join(folder,r.task+'.traj'));
    assert.equal(createHash('sha256').update(buf).digest('hex'),r.sha256);
    const steps=JSON.parse(buf).trajectory;
    const solved=res.includes(r.task);
    const usable=k=>typeof k==='string'&&k.trim().length>0;
    const state=x=>typeof x==='string'?x:Object.entries(x).sort(([a],[b])=>a.localeCompare(b));
    const samePair=(i,j)=>usable(steps[j].action)&&usable(steps[j].observation)
     && steps[i].action===steps[j].action&&steps[i].observation===steps[j].observation;
    const sameTriple=(i,j)=>samePair(i,j)&&JSON.stringify(state(steps[i].state))===JSON.stringify(state(steps[j].state));
    const first=(fn)=> {
      for(let j=1;j<steps.length-1;++j)for(let i=0;i<j;++i)if(fn(i,j))return j+1;
      return 0;
    };
    const hit=first(samePair),ext=first(sameTriple);
    let triple=0;
    for(let j=2;j<steps.length-1;++j)if(samePair(j-2,j)&&samePair(j-1,j)){triple=j+1;break}
    const rows=table.filter(x=>x.startsWith(s.series+','+r.task+','));
    assert.equal(rows.length,1);
    const cols=rows[0].split(',');
    assert.deepEqual([2,3,4,7,9].map(i=>+cols[i]),[+solved,steps.length,hit,triple,ext],r.task);
    totals[0]++;totals[1]+=steps.length;totals[2]+=+solved;totals[3]+=+!!hit;
    totals[4]+=+(solved&&!!hit);totals[5]+=+(solved&&!!ext);
  }
}
console.log(JSON.stringify({traces:totals[0],steps:totals[1],solved:totals[2],P2:totals[3],P2_solved:totals[4],S2_solved:totals[5]}))
