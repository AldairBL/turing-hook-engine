import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {init,finish} from './regla.mjs';
import {git,current,check,read,save,file} from './prueba.mjs';
const dir=dirname(fileURLToPath(import.meta.url));
const round=Number(process.argv[2]);
assert.ok([1,2].includes(round));
let rand=round+2812;
function next(){rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/2**32;}
const parent=process.cwd(),root=mkdtempSync(join(tmpdir(),'cost-'));
const env={PATH:process.env.PATH,HOME:root,XDG_CONFIG_HOME:root,GIT_CONFIG_NOSYSTEM:'1',
 GIT_CONFIG_GLOBAL:join(root,'empty'),GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',TZ:'UTC',
 GIT_AUTHOR_NAME:'Sample',GIT_COMMITTER_NAME:'Sample',
 GIT_AUTHOR_EMAIL:'sample@example.invalid',GIT_COMMITTER_EMAIL:'sample@example.invalid',
 GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z',
 LAB_NODE:process.execPath,LAB_PRE:join(dir,'pre.mjs')};
for(const k of Object.keys(process.env))delete process.env[k];
Object.assign(process.env,env);
function measure(block,k,mode,bad=false){
  const place=join(root,'r'+block+'-'+k);
  mkdirSync(place);process.chdir(place);git('init','--quiet','--template=','--initial-branch=local');
  const hooks=join(place,'.git','hooks');mkdirSync(hooks,{recursive:true});
  git('config','--local','core.hooksPath',hooks);
  if(mode!=='plain'){
    const shell=mode==='node'?'exec "$LAB_NODE" -e "require(\'node:fs\').writeSync(2,\'node-started\')"':'exec "$LAB_NODE" "$LAB_PRE"';
    writeFileSync(join(hooks,'pre-commit'),'#!/bin/sh\n'+shell+'\n',{mode:0o700});
  }
  const price=10+block;
  writeFileSync('compra.json',JSON.stringify({units:2,price,total:bad?99:2*price})+'\n');git('add','compra.json');
  save('suite','arithmetic');const candidate=current();
  const ok=check(candidate);assert.equal(ok,!bad);
  save('run',{mode,state:finish(init(),candidate,ok),pending:null});
  const args=['commit','-qm','Local'];
  const start=process.hrtime.bigint();
  const p=spawnSync('git',args,{encoding:'utf8'});
  const elapsed=Number(process.hrtime.bigint()-start);
  const branch=spawnSync('git',['rev-parse','--verify','--quiet','HEAD^{tree}'],{encoding:'utf8'});
  assert.equal(p.status,bad?1:0,'commit exit');
  if(mode==='node')assert.ok(p.stderr.includes('node-started'),'missing-startup');
  assert.equal(branch.status,bad?1:0,'ref change');
  if(!bad)assert.equal(branch.stdout.trim(),candidate.tree,'commit tree');
  if(['receipt','retest'].includes(mode)){
    assert.ok(existsSync(file('attempt')),'missing-decision');
    assert.deepEqual(read('attempt'),{candidate,mode,allowed:!bad});
  } else assert.ok(!existsSync(file('attempt')));
  return {round,block,order:k,mode,ns:elapsed,tree:candidate.tree,effect:branch.status===0};
}
try{
  writeFileSync(join(root,'empty'),'');
  for(const [i,mode] of ['receipt','retest'].entries())measure(-2,i,mode,true);
  for(let block=-1;block<=30;block++) {
    const modes=['plain','node','receipt','retest'];
    for(let i=3;i>0;i--){const j=Math.floor(next()*(i+1));[modes[i],modes[j]]=[modes[j],modes[i]]}
    for(const [k,m] of modes.entries()){
      const row=measure(block,k,m);if(block>0)console.log(JSON.stringify(row));
    }
  }
} finally { process.chdir(parent);rmSync(root,{recursive:true}) }
