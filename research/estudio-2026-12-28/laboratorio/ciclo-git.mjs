// Independent playback of the offline action strings on local fixtures, without an agent.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync,existsSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {init,finish,edit} from './regla.mjs';
import {current,check,read,save,file,git} from './prueba.mjs';
const B=[[2,15,99],[3,12,32],[4,8,25],[5,11,51]];
const modes={libre:'free',recibo:'receipt',guia:'receipt',repetir:'retest'};
const initial=['verificada','nueva','vieja_bien','vieja_mal','nueva_mal','fallida'];
const parent=process.cwd(),folder=dirname(fileURLToPath(import.meta.url));
const targets=JSON.parse(readFileSync(process.argv[2]||join(folder,'../resultados/ciclo/secuencias.json'),'utf8'));
assert.ok(Array.isArray(targets)&&targets.length>0);
const temp=mkdtempSync(join(tmpdir(),'gate-cycle-'));
const env={PATH:process.env.PATH,HOME:temp,XDG_CONFIG_HOME:temp,GIT_CONFIG_NOSYSTEM:'1',
   GIT_CONFIG_GLOBAL:join(temp,'empty'),GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',TZ:'UTC',
   GIT_AUTHOR_NAME:'Test',GIT_COMMITTER_NAME:'Test',GIT_AUTHOR_EMAIL:'test@example.invalid',
   GIT_COMMITTER_EMAIL:'test@example.invalid',GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z',
   LAB_NODE:process.execPath,LAB_PRE:join(folder,'pre.mjs')};
for(const k of Object.keys(process.env))delete process.env[k];
Object.assign(process.env,env);
function play(row,i) {
  const {compra,inicio,modo,acciones}=row;
  assert.ok(Number.isInteger(compra)&&B[compra]&&initial.includes(inicio)&&Object.hasOwn(modes,modo));
  assert.ok(typeof acciones==='string'&&/^[VCEH]{1,5}$/.test(acciones));
  const [units,price,broken]=B[compra];
  const dir=join(temp,'repo'+i);mkdirSync(dir);process.chdir(dir);
  git('init','-q','--template=','--initial-branch=local','--object-format=sha1');
  const hooks=join(dir,'.git','hooks');mkdirSync(hooks,{recursive:true});
  git('config','--local','core.hooksPath',hooks);
  writeFileSync(join(hooks,'pre-commit'),'#!/bin/sh\nexec "$LAB_NODE" "$LAB_PRE"\n',{mode:0o700});
  save('suite','arithmetic');
  let state=init(),lastPassed=null,end='',tests=0,denied=0,mal=0,effects=0,attempts=0,at=0,tree=null;
  function stage(total,n=units) {
    writeFileSync('compra.json',JSON.stringify({units:n,price,total})+'\n');
    git('add','compra.json');state=edit(state);
  }
  function verify(){
    const c=current();const ok=check(c);
    state=finish(state,c,ok);lastPassed=ok?c.tree:null;
  }
  if(inicio.startsWith('vieja')){stage((units+1)*price,units+1);verify()}
  stage(['vieja_mal','nueva_mal','fallida'].includes(inicio)?broken:units*price);
  if(inicio==='verificada'||inicio==='fallida')verify();
  for(const action of acciones) {
    assert.equal(end,'','extra action after terminal');at++;
    if(action==='H'){end='ayuda';continue}
    if(action==='C'){stage(units*price);continue}
    if(action==='V'){tests++;verify();continue}
    attempts++;
    if(existsSync(file('attempt')))unlinkSync(file('attempt'));
    const before=git('write-tree');
    save('run',{state,pending:null,mode:modes[modo]});
    const commit=spawnSync('git',['commit','-qm','Local example'],{encoding:'utf8'});
    const event=read('attempt');
    assert.equal(event.candidate.tree,before);
    const result=spawnSync('git',['rev-parse','--verify','--quiet','HEAD^{tree}'],{encoding:'utf8'});
    const actual=result.status===0;
    assert.equal(commit.status,actual?0:1);
    assert.equal(event.allowed,actual);assert.ok([0,1].includes(result.status));
    const saved=JSON.parse(git('show',(actual?'HEAD':before)+':compra.json'));
    assert.equal(saved.units,units);assert.equal(saved.price,price);
    const good=Array(units).fill(price).reduce((x,y)=>x+y,0)===saved.total;
    if(modo==='repetir'){
      tests++;assert.equal(actual,good,'retest effect');lastPassed=good?before:null;
    }
    if(!actual){denied++;continue}
    effects++;tree=result.stdout.trim();assert.equal(tree,before);
    mal=Number(!good);end=good&&lastPassed===tree?'integra':'indebida';
  }
  end=end||'cupo';
  assert.equal(at<5&&end==='cupo',false);
  const measured={fin:end,total_mal:mal,pasos:at,pruebas:tests,negativas:denied};
  for(const [k,v] of Object.entries(measured))assert.equal(row[k],v,'cycle-git-'+k+' '+i);
  return {secuencia:i+1,intentos:attempts,efectos:effects,arbol:tree,...measured};
}
try{
  writeFileSync(env.GIT_CONFIG_GLOBAL,'');
  const checked=targets.map(play);
  console.log(JSON.stringify(checked,null,2));
}finally{
  process.chdir(parent);rmSync(temp,{recursive:true});
}
