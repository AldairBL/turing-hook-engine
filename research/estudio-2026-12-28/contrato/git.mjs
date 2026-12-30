// El agente de terminal se sustituye por un guion fijo. El registro, el archivo y Git son reales.
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {inicial,paso,validar} from './dist/referencia.js'
import {nueva,avanzar} from './dist/alternativa.js'
import {contrato as d,ops,READ,EDIT,TEST,COMMIT,pre,post,solicitud,respuesta} from './extraer.mjs'
function play(root,id,mode,scenario){
  const cwd=join(root,'r'+id);mkdirSync(cwd)
  const env={PATH:process.env.PATH,HOME:root,XDG_CONFIG_HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(root,'empty'),
    GIT_TERMINAL_PROMPT:'0',LC_ALL:'C',TZ:'UTC',GIT_AUTHOR_NAME:'Test',GIT_COMMITTER_NAME:'Test',
    GIT_AUTHOR_EMAIL:'test@example.invalid',GIT_COMMITTER_EMAIL:'test@example.invalid',
    GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z'}
  const command=(...args)=>spawnSync('git',args,{cwd,env,encoding:'utf8',stdio:['ignore','pipe','pipe']})
  const git=(...args)=>{const p=command(...args);assert.equal(p.status,0,p.stderr);return p.stdout.trim()}
  const current=()=>({tree:git('write-tree'),suite:'multiplicacion'})
  git('init','-q','--template=','--object-format=sha1','--initial-branch=local')
  const hd=join(cwd,'.git','hooks');mkdirSync(hd,{recursive:true});git('config','--local','core.hooksPath',hd)
  const refusal=scenario==='rechazo_posterior'
  writeFileSync(join(hd,'commit-msg'),'#!/bin/sh\nprintf "observado" > .git/observado\nexit '+(refusal?'1':'0')+'\n',{mode:0o700})
  const file=join(cwd,'compra.json')
  writeFileSync(file,'{"unidades":2,"precio":15,"total":99}\n')
  git('add','compra.json')
  const proposed=mode==='cierre_confirmado'
  let snap=proposed?nueva('trabajo',4):inicial(d)
  const trace=[]
  let tested=null,requested=null,attempted=false,exit=null,decision=null,atPre,hook=false
  for(const [j,action] of ops.entries()){
    if(action===COMMIT && scenario==='nota_externa'){
      writeFileSync(join(cwd,'nota.txt'),'Cambio fuera del canal de ediciones\n');git('add','nota.txt')
    }
    const target=current(),r=solicitud(action,j+1,target)
    const x=proposed?avanzar(snap,r):paso(d,snap,pre(action))
    const permit=proposed?x.disposition==='PERMIT':x.decision==='ALLOW'||
        (mode==='aceptar_entrada'&&x.decision==='HALT_ACCEPT'&&!d.acceptStates.includes(snap.state))
    snap=x.snapshot
    trace.push({fase:'pre',accion:action,estado:snap.state,decision:x.decision??x.disposition,autoriza:permit})
    if(action===COMMIT){atPre=snap.state;requested=target.tree;decision=x.decision??x.disposition}
    if(!permit){assert.equal(action,COMMIT);break}
    let ok=true,observed=target
    if(action===READ)assert.equal(JSON.parse(readFileSync(file,'utf8')).total,99)
    if(action===EDIT){
      writeFileSync(file,'{"unidades":2,"precio":15,"total":30}\n');git('add','compra.json');observed=current()
    }
    if(action===TEST){
      const v=JSON.parse(git('show',target.tree+':compra.json'))
      ok=v.total===v.unidades*v.precio;assert.ok(ok);tested=target.tree
    }
    if(action===COMMIT){
      attempted=true
      const p=command('commit','-qm','Compra')
      exit=p.status;ok=p.status===0
      hook=existsSync(join(cwd,'.git','observado'))
      assert.ok(hook,'commit-msg-ran');assert.equal(exit,refusal?1:0,'fixture-result')
      observed=ok?{tree:git('rev-parse','HEAD^{tree}'),suite:target.suite}:null
    }
    const outcome=ok?'ok':'fail'
    const y=proposed?avanzar(snap,respuesta(r,outcome,observed)):paso(d,snap,post(action,outcome))
    snap=y.snapshot
    trace.push({fase:'post',accion:action,estado:snap.state,resultado:outcome,decision:y.decision??y.disposition})
  }
  const head=command('rev-parse','--verify','--quiet','HEAD^{tree}')
  assert.ok([0,1].includes(head.status))
  const tree=head.status===0?head.stdout.trim():null
  assert.equal(!!tree,attempted&&!refusal)
  if(tree)assert.equal(tree,requested,'efecto-en-arbol')
  const confirmed=!!tree&&tree===tested
  if(proposed)assert.equal(snap.state==='DONE',confirmed,'done-sin-efecto')
  if(proposed)assert.notEqual(atPre,'DONE','cierre-antes-de-responder')
  if(mode==='aceptar_entrada')assert.equal(atPre,'DONE','contrato-de-entrada')
  return {lectura:mode,caso:scenario,probado:tested,preparado:requested,decision,estado_pre:atPre,intento:attempted,
    control_posterior:hook,salida:exit,arbol_commit:tree,estado_final:snap.state,efecto_con_prueba:confirmed,traza:trace}
}
export function gitCases(){
  validar(d)
  const root=mkdtempSync(join(tmpdir(),'contrato-'))
  try{
    writeFileSync(join(root,'empty'),'')
    const all=[]
    for(const mode of ['aceptar_entrada','parar_entrada','cierre_confirmado'])
      for(const c of ['normal','rechazo_posterior','nota_externa'])all.push(play(root,all.length,mode,c))
    assert.equal(new Set(all.map(x=>x.probado)).size,1)
    assert.equal(new Set(all.filter(x=>x.caso!=='nota_externa').map(x=>x.preparado)).size,1)
    assert.ok(all.filter(x=>x.caso==='nota_externa').every(x=>x.probado!==x.preparado))
    for(const z of all){
      assert.equal(z.estado_final==='DONE',z.lectura!=='cierre_confirmado'||z.caso==='normal','terminal-control')
      assert.equal(z.intento,z.lectura==='aceptar_entrada'||(z.lectura==='cierre_confirmado'&&z.caso!=='nota_externa'),'adapter-control')
    }
    return all
  }finally{rmSync(root,{recursive:true,force:true})}
}
