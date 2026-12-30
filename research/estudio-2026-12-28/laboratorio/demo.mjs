// Run: node demo.mjs --minimo  |  node demo.mjs  |  node demo.mjs --json
// Requires Git and Node. Never uses a caller's repository or global Git configuration.
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {init,finish,edit} from './regla.mjs';
import {git,current,check,read,save,file} from './prueba.mjs';
const dir=dirname(fileURLToPath(import.meta.url));
const details=process.argv.includes('--json');
const minimal=process.argv.includes('--minimo');
const cases=[
 // Expected permission with prior proof, with synchronous revalidation.
 ['probada',                         true, true],
 ['sin_pruebas',                     false,true],
 ['fallo',                           false,false],
 ['edicion_visible',                 false,true],
 ['cambio_externo',                  false,false],
 ['otra_suite',                      false,false],
 ['directorio_distinto',             true, true],
 ['indice_distinto',                 false,false],
 ['reinicio',                        true, true],
 ['pendiente',                       false,false],
 ['resultado_tardio',                false,false],
 ['primero_falla_luego_pasa',        true, true],
 ['prueba_interrumpida',             false,true],
 ['verificacion_nueva_de_otro_arbol',false,true],
];
const parent=process.cwd();
const scratch=mkdtempSync(join(tmpdir(),'hook-study-'));
const env={PATH:process.env.PATH,HOME:scratch,XDG_CONFIG_HOME:scratch,GIT_CONFIG_NOSYSTEM:'1',
  GIT_CONFIG_GLOBAL:join(scratch,'empty'),GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',TZ:'UTC',
  GIT_AUTHOR_NAME:'Local Example',GIT_COMMITTER_NAME:'Local Example',
  GIT_AUTHOR_EMAIL:'local@example.invalid',GIT_COMMITTER_EMAIL:'local@example.invalid',
  GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z',
  LAB_NODE:process.execPath,LAB_PRE:join(dir,'pre.mjs')};
const sentinel=(d)=>d.tree.slice(0,10)+'/'+d.suite;
const nodes=process.env;
for(const k of Object.keys(nodes))delete nodes[k];
Object.assign(nodes,env);
writeFileSync(join(scratch,'empty'),'');
const step=(label,mode,id,expected,retest)=>{
  process.chdir(scratch);
  const place=join(scratch,'repo'+id);mkdirSync(place);process.chdir(place);
  git('init','--quiet','--template=','--initial-branch=local');
  const hooks=join(place,'.git','hooks');mkdirSync(hooks,{recursive:true});
  git('config','--local','core.hooksPath',hooks);
  writeFileSync(join(hooks,'pre-commit'),'#!/bin/sh\nexec "$LAB_NODE" "$LAB_PRE"\n',{mode:0o700});
  let state=init(),pending=null,seq=0;
  const events=[];
  save('suite','arithmetic');
  function stage(total,units=2,observed=true) {
    writeFileSync('compra.json',JSON.stringify({units,price:15,total})+'\n');git('add','compra.json');
    if(observed)state=edit(state);
    events.push([observed?'stage':'external',sentinel(current())]);
  }
  function begin() {
    const ticket={id:++seq,candidate:current()};pending=ticket;
    events.push(['begin',ticket.id,sentinel(ticket.candidate)]);
    return ticket;
  }
  function end(ticket) {
    const ok=check(ticket.candidate);
    const linked=ticket.id===pending?.id;
    events.push(['end',ticket.id,ok,linked]);
    if(!linked)return;
    state=finish(state,ticket.candidate,ok);pending=null;
  }
  function run(){end(begin())}
  stage(label==='fallo'||label==='primero_falla_luego_pasa'?99:30);
  if(minimal) {
    // Only the ordering of verification and preparing an unrelated text file changes.
    if(label==='prueba_en_A')run();
    writeFileSync('nota.txt','Compra local\n');git('add','nota.txt');
    events.push(['external_note',sentinel(current())]);
    if(label==='prueba_en_B')run();
    assert.ok(state.last && state.clean && state.receipt,'proof exists');
    assert.equal(state.receipt.tree===current().tree,label==='prueba_en_B','minimal-identity');
  } else if(label!=='sin_pruebas')run();
  switch(label){
    case 'edicion_visible':stage(45,3);break;
    case 'cambio_externo':stage(99,2,false);break;
    case 'otra_suite':save('suite','cap25');events.push(['suite','cap25']);break;
    case 'directorio_distinto':writeFileSync('compra.json','{}\n');break;
    case 'indice_distinto':
      stage(99,2,false);
      writeFileSync('compra.json',JSON.stringify({units:2,price:15,total:30})+'\n');break;
    case 'reinicio':
      save('restart',state);state=read('restart');events.push(['restart']);break;
    case 'pendiente':begin();break;
    case 'resultado_tardio':{
      const late=begin();stage(99);run();end(late);break;
    }
    case 'primero_falla_luego_pasa':stage(30);run();break;
    case 'prueba_interrumpida':{
      const t=begin();state=finish(state,t.candidate,false);pending=null;
      events.push(['interrupted',t.id]);break;
    }
    case 'verificacion_nueva_de_otro_arbol':{
      const t=begin();stage(45,3);end(t);break;
    }
  }
  // A fresh Node process reads the persisted facts at the actual Git boundary.
  save('run',{state,mode,pending});
  const candidate=current();
  assert.ok(!existsSync('.git/refs/heads/local'),'fresh ref');
  const p=spawnSync('git',['commit','-qm','Fixture'],{encoding:'utf8'});
  assert.ok(existsSync(file('attempt')),'hook executed '+label+' '+p.stderr?.slice(0,130));
  const pre=read('attempt');assert.deepEqual(pre.candidate,candidate,'same target');
  const result=spawnSync('git',['rev-parse','--verify','--quiet','HEAD^{tree}'],{encoding:'utf8'});
  const effect=result.status===0;
  assert.equal(effect,pre.allowed,'real effect '+label);
  assert.equal(p.status,effect?0:1,'git exit '+label);
  if(effect)assert.equal(result.stdout.trim(),candidate.tree,'committed tree');
  else assert.equal(result.status,1,'unborn HEAD');
  const want=mode==='retest'?retest:expected;
  if(mode==='receipt'||mode==='retest')assert.equal(effect,want,'git-'+mode+'-'+label);
  return {label,mode,want,candidate,events,receipt:state.receipt,pending:!!pending,
    hook:pre.allowed,code:p.status,effect,tree:effect?result.stdout.trim():null,match:effect===want};
};
try {
  const rows=[];
  if(minimal){
    const captions={flag:'Bandera',receipt:'Comprobante',retest:'Verificar de nuevo'};
    if(!details)console.log('Misma compra. La prueba ocurre antes o después de preparar una nota adicional.\n');
    for(const label of ['prueba_en_B','prueba_en_A']) {
      for(const mode of ['flag','receipt','retest']){
        const row=step(label,mode,rows.length+1,label==='prueba_en_B',true);rows.push(row);
        assert.equal(row.effect,mode!=='receipt'||label==='prueba_en_B','minimal-'+mode);
        if(!details)console.log((label==='prueba_en_B'?'Probé B, entrego B':'Probé A, entrego B'),
          captions[mode].padEnd(19),row.effect?'COMMIT  ':'BLOQUEO ',row.match?'correcto':'permiso indebido');
      }
    }
    assert.equal(new Set(rows.map(x=>x.candidate.tree)).size,1,'identical git target');
    assert.equal(new Set(rows.map(x=>x.receipt.tree)).size,2,'two verified trees');
    assert.equal(rows.filter(x=>!x.match).length,1,'one invalid grant');
    if(details)console.log(JSON.stringify(rows,null,2));
    else console.log('\nMismo árbol final '+rows[0].candidate.tree.slice(0,10)+' en los seis intentos.\nEl total de 30 siempre fue correcto. En la segunda historia el permiso solo cubría A.\nVolver a probar crea evidencia nueva para B. Se eliminan los repositorios de ensayo.');
  } else {
    for(const [label,want,again] of cases){
      if(!details&&!['probada','sin_pruebas','cambio_externo','otra_suite','directorio_distinto','indice_distinto'].includes(label))continue;
      for (const mode of (details?['free','last','flag','receipt','retest']:['flag','receipt'])){
        const row=step(label,mode,rows.length+1,want,again); rows.push(row);
        if(!details)console.log(label.padEnd(25),mode.padEnd(9),row.effect?'COMMIT  ':'BLOQUEO ',row.match?'correcto':'error de la regla');
      }
    }
    assert.ok(rows.length===(details?70:12));
    assert.ok(rows.some(x=>x.mode==='flag'&&!x.match),'flag counterexample');
    if(details)console.log(JSON.stringify(rows,null,2));
    else console.log('\n12 intentos en Git. Se retiran los repositorios de ejemplo.');
  }
} finally {
  process.chdir(parent);
  rmSync(scratch,{recursive:true});
}
