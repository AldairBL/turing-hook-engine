import assert from 'node:assert/strict'
import {inicial,paso,local,elegir,menu,validar,restaurar,proyeccion} from './dist/referencia.js'
import {nueva,avanzar} from './dist/alternativa.js'
import {contrato as d,ops,READ,EDIT,TEST,COMMIT,pre,post,solicitud,respuesta,limits,freeze,a,b} from './extraer.mjs'

const events=[...ops,'OTRA'].flatMap(k=>[pre(k),post(k),post(k,'fail')])
const base=ops.flatMap(k=>[pre(k),post(k)])
const tup=s=>[s.state,s.head,s.tape.map(c=>c.symbol)]
const sig=s=>JSON.stringify(tup(s))
const obs=r=>JSON.stringify([r.nextState,r.decision,r.allowedActions])
const check=(s,cond)=>assert.ok(cond,s)

function trace(def,items){
  let s=inicial(def),data=[]
  for(const e of items){
    const x=paso(def,freeze(s),freeze(e))
    assert.deepEqual(x,paso(def,JSON.parse(JSON.stringify(s)),e),'persistencia')
    s=x.snapshot
    data.push({evento:e,decision:x.decision,razon:x.reason,configuracion:tup(s),pasos:s.stepCount,
       apariciones:s.configHistory.filter(h=>h===s.configHistory.at(-1)).length,opciones:x.allowedActions})
  }
  return data
}
// Cierre por punto fijo. La proyección observable excluye historial y presupuesto de forma deliberada.
export function cierre(def=d){
  const seen=new Map(),queue=[inicial(def)]
  const rows=[]
  while(queue.length){
    const s=queue.shift()
    if(seen.has(sig(s)))continue
    assert.ok(seen.size<100,'cierre-sin-cota')
    seen.set(sig(s),s)
    for (const e of events){
      const r=local(def,freeze(s),e)
      rows.push({origen:tup(s),evento:e,destino:tup(r.snapshot),decision:r.decision,opciones:r.allowedActions})
      if(!seen.has(sig(r.snapshot)))queue.push(r.snapshot)
    }
  }
  const reps=new Map(),diff=[]
  for(const s of seen.values()){
    const z=reps.get(s.state)
    if(!z)reps.set(s.state,s)
    else for(const e of events){
      const l=local(def,z,e),r=local(def,s,e)
      if(obs(l)!==obs(r))diff.push({a:tup(z),b:tup(s),evento:e,observaciones:[JSON.parse(obs(l)),JSON.parse(obs(r))]})
    }
  }
  return {configuraciones:seen.size,fases:reps.size,pares:rows.length,entradas:events.length,diferencias:diff,
      alcanzables:[...seen.values()].map(s=>({configuracion:tup(s),menu:menu(def,s)})),transiciones:rows}
}
function maquina(){
  const minimized=cierre()
  check('equivalencia-de-fases',minimized.diferencias.length===0)
  assert.equal(minimized.fases,6);assert.equal(minimized.configuraciones,10);assert.equal(minimized.pares,150)
  // Sensibilidad. Una sola guarda de lectura condiciona RUN_TESTS a DIRTY.
  const edited={...d,transitions:d.transitions.map(r=>r.on===TEST&&r.phase==='pre'?{...r,read:'DIRTY'}:r)}
  const changed=cierre(validar(edited))
  check('control-de-cinta',changed.diferencias.length>0)
  const p=trace(d,[pre(READ),pre(EDIT),pre(TEST)])
  const q=trace(d,[pre(READ),pre(EDIT),pre(EDIT),pre(TEST)])
  assert.equal(p.at(-1).configuracion[0],q.at(-1).configuracion[0])
  assert.notDeepEqual(p.at(-1).configuracion[2],q.at(-1).configuracion[2])
  return {...minimized,control_guarda:changed.diferencias,detector_conserva_diferencia:[p.at(-1),q.at(-1)]}
}
export function matrices(){
  const rows=[]
  for(let mask=0;mask<16;mask++){
    const outputs=ops.map((_,i)=>(mask&(1<<i))?'ok':'fail')
    let x=inicial(d),y=nueva('trabajo',4),receipt=false,other=false
    let before=null
    const steps=[]
    for(const [i,k] of ops.entries()){
      const e=solicitud(k,i+1);const prev=x
      const o=paso(d,x,pre(k)),p=avanzar(y,e)
      x=o.snapshot;y=p.snapshot
      const go=o.decision==='ALLOW'||(o.decision==='HALT_ACCEPT'&&!d.acceptStates.includes(prev.state))
      const run=p.disposition==='PERMIT'
      if(k===COMMIT)before=x.state
      if(go)x=paso(d,x,post(k,outputs[i])).snapshot
      if(run)y=avanzar(y,respuesta(e,outputs[i])).snapshot
      if(k===COMMIT){receipt=go&&outputs[i]==='ok';other=run&&outputs[i]==='ok'}
      steps.push({accion:k,previsto:outputs[i],original:go?outputs[i]:'sin_llamada',alternativa:run?outputs[i]:'sin_llamada'})
    }
    assert.equal(y.state==='DONE',outputs.every(z=>z==='ok'),'cuatro-efectos')
    rows.push({caso:mask,latentes:outputs.join('/'),pre_commit:before,original:x.state,commit:receipt,
       cuatro_exitos:outputs.every(x=>x==='ok'),alternativa:y.state,commit_alternativa:other,detalle:steps})
  }
  assert.equal(rows.filter(r=>r.original==='DONE').length,8)
  assert.equal(rows.filter(r=>r.original==='DONE'&&!r.commit).length,4)
  return rows
}
function scenarios(){
  const empty=inicial(d),read=pre(READ),edit=pre(EDIT),commit=pre(COMMIT),test=pre(TEST)
  const t=trace(d,base)
  assert.equal(t[0].configuracion[2][0],'CTX_OK')
  assert.deepEqual(t[2].configuracion,['EDITING',1,['DIRTY','_']],'derecha-blank')
  assert.deepEqual(t[4].configuracion,['TESTING',1,['DIRTY','_']],'keep-simbolo')
  assert.equal(t[6].decision,'HALT_ACCEPT')
  assert.equal(t[7].razon,'terminal_aceptacion')
  const early=trace(d,[read,edit,commit])
  const bad=early.at(-1)
  assert.equal(bad.decision,'DENY');assert.deepEqual(bad.opciones,[EDIT,TEST],'menu-edicion')
  assert.deepEqual(early[1].configuracion,bad.configuracion)
  assert.equal(bad.pasos,3,'denegacion-contada')
  const editReadFail=trace(d,[read,post(READ,'fail'),edit])
  assert.equal(editReadFail[2].decision,'ALLOW','lectura-fallida')
  const orphan=trace(d,[read,edit,test,post(TEST,'ok','otra-invocacion'),commit])
  assert.equal(orphan[3].configuracion[0],'VERIFIED','no-correlacion')
  const denied=trace(limits(8,2),[commit,commit,read])
  assert.equal(denied[1].razon,'maxRepeatConfig','contador-denegadas')
  assert.equal(denied[2].decision,'HALT_REJECT')
  const cycle=[read,edit,test,post(TEST,'fail'),test,post(TEST,'fail'),test,post(TEST),commit]
  const second=trace(limits(16,2),cycle.slice(0,6))
  const third=trace(limits(16,3),cycle)
  assert.equal(second.at(-1).razon,'maxRepeatConfig','umbral-fallo')
  assert.equal(third.at(-1).configuracion[0],'DONE')
  const varied=trace(limits(8,2),[read,edit,...[1,2,3,4].flatMap(n=>[pre(TEST,'v'+n),post(TEST,'fail','v'+n)])].slice(0,9))
  assert.equal(varied.at(-1).razon,'maxSteps')
  const once=trace(limits(8,1),[read]);assert.equal(once[0].razon,'maxRepeatConfig','umbral-uno')
  const menu0=trace(limits(3,4),[read,edit,commit,test])
  assert.deepEqual(menu0[2].opciones,[EDIT,TEST]);assert.equal(menu0[3].razon,'maxSteps')
  const budget=Array.from({length:6},(_,i)=>{
    const all=trace(limits(i+1,8),base)
    const first=all.findIndex(r=>r.decision==='HALT_REJECT'||r.decision==='HALT_ACCEPT')
    return {maxSteps:i+1,primer_terminal:first+1,evento:all[first].evento,razon:all[first].razon,estado:all[first].configuracion[0],ejecucion:all}
  })
  assert.equal(budget[2].evento.phase,'post')
  assert.equal(budget[2].evento.action,TEST)
  assert.equal(budget[2].estado,'HALT_MAX_STEPS','cupo-partido')
  const after=trace(d,[post(READ,'fail')])
  assert.equal(after[0].pasos,0)
  const left={...d,transitions:[{...d.transitions[0],move:'L'}]}
  assert.equal(paso(validar(left),empty,read).snapshot.head,0,'limite-izquierdo')
  // Dos estados con la misma proyección pueden tener distinto cupo restante.
  const end={...empty,stepCount:1,configHistory:['otro']}
  assert.equal(proyeccion(empty,read),proyeccion(end,read))
  assert.equal(paso(limits(1,2),empty,read).decision,'ALLOW')
  assert.equal(paso(limits(1,2),end,read).decision,'HALT_REJECT')
  // Una misma orden de comprobación puede devolver "ok" en dos sondeos pendientes.
  const wait={...limits(12,2),transitions:[
     {from:'IDLE',on:'CONSULTAR',phase:'pre',read:'*',to:'IDLE',move:'S'},
     {from:'IDLE',on:'CONSULTAR',phase:'post',outcome:'ok',read:'*',to:'IDLE',move:'S'}]}
  const poll=[pre('CONSULTAR'),post('CONSULTAR'),pre('CONSULTAR'),post('CONSULTAR'),pre('CONSULTAR'),post('CONSULTAR')]
  const poll2=trace(validar(wait),poll.slice(0,3))
  const poll4=trace({...wait,limits:{maxSteps:12,maxRepeatConfig:4}},poll)
  assert.equal(poll2.at(-1).razon,'maxRepeatConfig','sondeo-truncado')
  assert.ok(poll4.every(r=>r.decision==='ALLOW'))
  return {nominal:t,temprano:early,lectura_fallida:editReadFail,huella_ajena:orphan,denegadas:denied,
     fallos_umbral_dos:second,falla_falla_exito_umbral_tres:third,huellas_distintas:varied,umbral_uno:once,
     menu_sin_cupo:menu0,limites:budget,sondeo_umbral_dos:poll2,sondeo_umbral_cuatro:poll4}
}

function comodines(){
  const r={phase:'post',on:TEST,read:'_',move:'S'}
  const A={...r,from:'TESTING',to:'EDITING'}
  const B={...r,from:'*',outcome:'ok',to:'VERIFIED'}
  const conflict={...d,transitions:[A,B]},v=post(TEST)
  const table=[]
  for(const rules of [[A,B],[B,A]]){
    const x={...conflict,transitions:rules}
    validar(x,false)
    assert.throws(()=>validar(x),/ambiguedad/,'cruce-ambiguo')
    const row={orden:rules.map(r=>r.to),por_estado:elegir(x,'TESTING','_',v,'estado').to,
      por_resultado:elegir(x,'TESTING','_',v,'resultado').to}
    assert.equal(row.por_estado,'EDITING');assert.equal(row.por_resultado,'VERIFIED')
    table.push(row)
  }
  const exact={...A,read:'*'}
  const choose={...d,transitions:[exact,B]}
  assert.equal(elegir(validar(choose),'TESTING','_',v).to,'VERIFIED','lectura-exacta')
  const invalid=[
    ['duplicado',{transitions:[A,A]}],
    ['inicial',{initialState:'HALT_LOOP'}],
    ['inicial',{initialState:'inexistente'}],
    ['origen',{transitions:[{...A,from:'DONE'}]}],
    ['estados',{states:[...d.states,d.states[0]]}],
    ['alfabeto',{tapeAlphabet:[...d.tapeAlphabet,'_']}],
    ['blanco',{tapeAlphabet:['x']}],
    ['terminales',{acceptStates:['HALT_MAX_STEPS']}],
    ['destino_de_parada',{haltStates:{...d.haltStates,onLoop:'DONE'}}],
    ['reservado',{tapeAlphabet:[...d.tapeAlphabet,'*']}],
    ['escritura',{transitions:[{...A,write:'fuera'}]}],
    ['lectura',{transitions:[{...A,read:'fuera'}]}],
    ['dominio',{transitions:[{...A,move:'X'}]}],
    ['destino',{transitions:[{...A,to:'fuera'}]}],
    ['desenlace',{transitions:[{...B,phase:'pre'}]}],
    ['limite',{limits:{maxSteps:1.5,maxRepeatConfig:1}}],
    ['limite',{limits:{maxSteps:0,maxRepeatConfig:1}}],
    ['limite',{limits:{maxSteps:1,maxRepeatConfig:Infinity}}]]
  for(const [name,patch] of invalid)assert.throws(()=>validar({...d,...patch}),new RegExp(name),name)
  const s=inicial(d)
  for(const patch of [{head:-1},{head:1},{tape:[]},{stepCount:-1},{tape:[{symbol:'X'}]},{state:'OTRO'}])
    assert.throws(()=>restaurar(d,{...s,...patch}))
  for(const input of [{...pre(TEST),outcome:'ok'},{...pre(TEST),phase:'post'}])
    assert.throws(()=>paso(d,s,input),/forma_evento/)
  return {reglas:[A,B],evento:v,estado:'TESTING',lectura:'_',empates:table,
       definiciones_invalidas:invalid.map(([k])=>k),snapshots_invalidos:6,eventos_invalidos:2}
}
function nuevo(){
  let s=nueva('trabajo',4)
  const steps=[]
  for(const [j,k] of ops.entries()){
    const req=solicitud(k,j+1),x=avanzar(freeze(s),freeze(req))
    assert.equal(x.disposition,'PERMIT','paso-nominal')
    const p=x.snapshot,ret=respuesta(req)
    assert.equal(avanzar(p,ret).disposition,'RECORD','registro-en-cupo')
    assert.equal(avanzar(p,{...ret,id:j}).disposition,'IGNORE','id-ajeno')
    assert.equal(avanzar(p,{...ret,session:'pasado'}).disposition,'IGNORE','sesion-ajena')
    assert.equal(avanzar(p,{...ret,action:'OTRA'}).disposition,'IGNORE','otra-accion')
    for(const other of [{...ret,id:j},{...ret,action:'OTRA'},{...ret,session:'pasado'}])
      assert.deepEqual(avanzar(p,other).snapshot,p)
    assert.equal(avanzar(p,req).disposition,'DENY','un-intento')
    const y=avanzar(freeze(p),freeze(ret))
    assert.equal(y.disposition,'RECORD')
    assert.equal(avanzar(y.snapshot,ret).disposition,'IGNORE','duplicado')
    assert.equal(avanzar(p,respuesta(req,'unknown')).snapshot.state,'REVIEW')
    if(k===TEST)assert.equal(avanzar(p,respuesta(req,'ok',b)).snapshot.state,'EDITING','evidencia-de-otro')
    if(k===COMMIT){
      assert.equal(p.state,'COMMITTING','cierre-anticipado')
      assert.equal(y.snapshot.state,'DONE','ultima-respuesta')
      assert.equal(avanzar(p,respuesta(req,'ok',b)).snapshot.state,'REVIEW','efecto-no-confirmado')
      assert.equal(avanzar(p,respuesta(req,'fail',null)).snapshot.state,'EDITING','fallo-real')
      assert.equal(avanzar(s,solicitud(COMMIT,4,b)).disposition,'DENY','otro-arbol')
      assert.equal(avanzar(s,solicitud(COMMIT,4,{...a,suite:'cambio'})).disposition,'DENY','otra-suite')
    }
    steps.push({pre:req,reserva:p.state,intentos:p.attempts,post:ret,confirmado:y.snapshot.state})
    s=y.snapshot
  }
  assert.equal(s.state,'DONE');assert.equal(avanzar(s,solicitud(EDIT,5)).disposition,'DENY')
  let denied=nueva('trabajo',2)
  for(const i of [1,2])denied=avanzar(denied,solicitud(COMMIT,i)).snapshot
  assert.equal(avanzar(denied,solicitud(READ,3)).reason,'sin_cupo','contar-denegadas')
  const first=solicitud(READ,1)
  const pending=avanzar(nueva('trabajo',2),first).snapshot
  const full=avanzar(pending,solicitud(READ,2)).snapshot
  assert.equal(avanzar(full,respuesta(first)).snapshot.state,'CONTEXT_READ','registrar-en-limite')
  return steps
}
export function properties(){
  validar(d)
  return {cruce:comodines(),propuesta:nuevo(),maquina:maquina(),matriz:matrices(),escenarios:scenarios()}
}
