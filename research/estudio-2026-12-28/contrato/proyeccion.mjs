import assert from 'node:assert/strict'
import {inicial,local,paso,proyeccion} from './dist/referencia.js'
import {READ,EDIT,TEST,COMMIT,pre,post,limits} from './extraer.mjs'
export function projections(){
  const d=limits(32,2)
  function follow(seq,policy){
    let snap=inicial(d),seen=new Map(),rows=[]
    for(const e of seq){
      const direct=paso(d,snap,e)
      const result=local(d,snap,e)
      const s=result.snapshot
      let key=JSON.parse(proyeccion(s,e))
      if(policy==='sin_cinta')key=[s.state,e.phase,e.action,e.outcome??null,e.fingerprint]
      if(policy==='separar_decision')key.push(result.decision)
      let n=0
      if(result.reason!=='post_sin_regla'){
        const k=JSON.stringify(key);n=(seen.get(k)??0)+1;seen.set(k,n)
      }
      const final=n>=2?'HALT_LOOP':s.state
      const decision=n>=2?'HALT_REJECT':result.decision
      if(policy==='contrato'){
        assert.equal(final,direct.nextState,'proyeccion-literal')
        assert.equal(decision,direct.decision,'decide-literal')
      }
      rows.push({evento:e,estado_previo:snap.state,antes_del_detector:result.decision,
          clave:n?key:null,apariciones:n,estado_final:final,decision})
      snap=policy==='contrato'?direct.snapshot:s
      if(n>=2||final==='DONE')break
    }
    return rows
  }
  const retry=[pre(READ),post(READ),pre(EDIT),post(EDIT),pre(TEST),post(TEST,'fail'),pre(TEST),post(TEST),pre(COMMIT)]
  const reread=[pre(READ),post(READ),pre(READ)]
  const result={reintento:{contrato:follow(retry,'contrato'),sin_cinta:follow(retry,'sin_cinta')},
    lectura:{contrato:follow(reread,'contrato'),separar_decision:follow(reread,'separar_decision')}}
  assert.equal(result.reintento.contrato.at(-1).estado_final,'DONE','distincion-cinta')
  assert.equal(result.reintento.sin_cinta.at(-1).estado_final,'HALT_LOOP','colapso-sin-cinta')
  assert.equal(result.lectura.contrato.at(-1).antes_del_detector,'DENY')
  assert.equal(result.lectura.contrato.at(-1).estado_final,'HALT_LOOP','lectura-contada')
  assert.equal(result.lectura.separar_decision.at(-1).decision,'DENY','separar-la-decision')
  return result
}
