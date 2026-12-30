// Lectura de laboratorio del extracto. Los hechos vienen de fuera.
// No se ejecuta ninguna herramienta. No hay acceso a archivos, reloj, red ni procesos.
import type {HookEvent, MachineSnapshot, TransitionRule, StepResult, TuringMachineDefinition} from './types.js'
type D = TuringMachineDefinition
type S = MachineSnapshot
type R = TransitionRule
type E = HookEvent
type Match = 'estado' | 'resultado' | 'rechazar'
export function inicial(d:D): S {
  return {state:d.initialState,tape:[{symbol:'_'}],head:0,stepCount:0,configHistory:[]}
}
function exigir(cond:boolean, code:string): asserts cond {
  if(!cond) throw new Error(code)
}
function conjunto(xs:readonly string[], code:string){
  exigir(new Set(xs).size===xs.length && xs.every(x=>typeof x==='string' && x.trim().length>0),code)
}
function terminal(d:D,s:string) {
  return d.acceptStates.includes(s)||d.rejectStates.includes(s)
}
function corresponde(r:R,q:string,sym:string,e:E){
  return (r.from===q||r.from==='*') && r.phase===e.phase && r.on===e.action
      && (r.outcome===undefined||r.outcome===e.outcome) && (r.read===sym||r.read==='*')
}
// La precedencia de lectura está en el documento. El resto es una decisión explícita de este ensayo.
// Tras la lectura exacta se prefiere la regla que especifica todas las dimensiones de otra y alguna más.
export function elegir(d:D,q:string,sym:string,e:E,tie:Match='rechazar'):R|undefined {
  let rs=d.transitions.filter(r=>corresponde(r,q,sym,e))
  if(rs.some(r=>r.read===sym))rs=rs.filter(r=>r.read===sym)
  const maxima=rs.filter(r=>!rs.some(t=>t!==r &&
    (t.from===r.from||r.from==='*') && (t.outcome===r.outcome||r.outcome===undefined) &&
    (t.from!==r.from||t.outcome!==r.outcome)))
  if(maxima.length<=1)return maxima[0]
  if(tie==='rechazar')throw new Error('ambiguedad')
  const pref=maxima.filter(t=>tie==='estado'?t.from===q:t.outcome===e.outcome)
  exigir(pref.length===1,'empate')
  return pref[0]
}
// Comprobaciones del documento más algunas decisiones conservadoras explícitas.
export function validar(d:D,strict=true){
  conjunto(d.states,'estados');conjunto(d.tapeAlphabet,'alfabeto')
  conjunto(d.acceptStates,'aceptacion');conjunto(d.rejectStates,'rechazo')
  exigir(d.states.length>0 && d.states.includes(d.initialState)&&!d.rejectStates.includes(d.initialState),'inicial')
  exigir(d.tapeAlphabet.includes('_'),'blanco')
  exigir([...d.acceptStates,...d.rejectStates].every(q=>d.states.includes(q)) &&
      d.acceptStates.every(q=>!d.rejectStates.includes(q)),'terminales')
  exigir(d.rejectStates.includes(d.haltStates.onLoop)&&d.rejectStates.includes(d.haltStates.onMaxSteps),'destino_de_parada')
  exigir(!d.states.includes('*')&&!d.tapeAlphabet.includes('*'),'reservado')
  for(const n of [d.limits.maxSteps,d.limits.maxRepeatConfig])exigir(Number.isSafeInteger(n)&&n>=1,'limite')
  const ids=new Set<string>()
  for(const r of d.transitions){
    exigir((d.states.includes(r.from)||r.from==='*')&&!terminal(d,r.from),'origen')
    exigir(d.states.includes(r.to),'destino')
    exigir(r.read==='*'||d.tapeAlphabet.includes(r.read),'lectura')
    exigir(r.write===undefined||d.tapeAlphabet.includes(r.write),'escritura')
    exigir(['pre','post'].includes(r.phase)&&['L','R','S'].includes(r.move)&&r.on.trim()!=='','dominio')
    exigir(r.outcome===undefined||(r.phase==='post'&&['ok','fail'].includes(r.outcome)),'desenlace')
    const id=JSON.stringify([r.from,r.phase,r.on,r.outcome??'*',r.read])
    exigir(!ids.has(id),'duplicado');ids.add(id)
  }
  if(strict){
    for(const q of d.states.filter(q=>!terminal(d,q))) for(const sym of d.tapeAlphabet){
      for(const action of new Set(d.transitions.map(r=>r.on))){
        elegir(d,q,sym,{phase:'pre',action,fingerprint:'ejemplo'})
        for(const outcome of ['ok','fail'] as const)elegir(d,q,sym,{phase:'post',outcome,action,fingerprint:'ejemplo'})
      }
    }
  }
  return d
}
export function restaurar(d:D,s:S):S {
  exigir(d.states.includes(s.state),'estado_snapshot')
  exigir(Number.isSafeInteger(s.stepCount)&&s.stepCount>=0,'contador')
  exigir(s.tape.length>0&&Number.isSafeInteger(s.head)&&s.head>=0&&s.head<s.tape.length,'cabezal')
  exigir(s.tape.every(c=>d.tapeAlphabet.includes(c.symbol)),'celda')
  exigir(s.configHistory.every(x=>typeof x==='string'),'historial')
  return s
}
export function menu(d:D,s:S): string[] {
  if(terminal(d,s.state))return []
  const sym=s.tape[s.head]!.symbol
  return Array.from(new Set(d.transitions.filter(r=>r.phase==='pre'&&
    (s.state===r.from||r.from==='*')&&(r.read===sym||r.read==='*')).map(r=>r.on))).sort()
}
// La prueba compara directamente tuplas serializadas. No selecciona una función de hash.
export function proyeccion(s:S,e:E):string {
  return JSON.stringify([s.state,s.head,s.tape.map(c=>c.symbol),e.phase,e.action,e.outcome??null,e.fingerprint])
}
// Una transición del procedimiento sin presupuestos. Se usa también para la prueba de equivalencia.
export function local(d:D,s:S,e:E):StepResult {
  const result=(decision:StepResult['decision'],next:S,reason:string,allowedActions:string[]=[]):StepResult=>
      ({decision,previousState:s.state,nextState:next.state,snapshot:next,reason,allowedActions})
  if(d.rejectStates.includes(s.state))return result('HALT_REJECT',s,'terminal_rechazo')
  if(d.acceptStates.includes(s.state))return result('HALT_ACCEPT',s,'terminal_aceptacion')
  const r=elegir(d,s.state,s.tape[s.head]!.symbol,e)
  if(!r)return e.phase==='post'?result('ALLOW',s,'post_sin_regla'):result('DENY',s,'pre_sin_regla',menu(d,s))
  const tape=s.tape.slice()
  if(r.write!==undefined)tape[s.head]={symbol:r.write}
  const head=Math.max(0,s.head+(r.move==='R'?1:r.move==='L'?-1:0))
  if(head===tape.length)tape.push({symbol:'_'})
  const next={...s,state:r.to,tape,head}
  return result(d.acceptStates.includes(r.to)?'HALT_ACCEPT':d.rejectStates.includes(r.to)?'HALT_REJECT':'ALLOW',next,'regla')
}
export function paso(d:D,s:S,e:E):StepResult {
  restaurar(d,s)
  exigir((e.phase==='pre'&&e.outcome===undefined)||(e.phase==='post'&&(e.outcome==='ok'||e.outcome==='fail')),'forma_evento')
  exigir(e.action.trim().length>0&&e.fingerprint.length>0,'accion')
  if(terminal(d,s.state))return local(d,s,e)
  if(s.stepCount>=d.limits.maxSteps) {
    const next={...s,state:d.haltStates.onMaxSteps}
    return {decision:'HALT_REJECT',previousState:s.state,nextState:next.state,snapshot:next,reason:'maxSteps',allowedActions:[]}
  }
  const r=local(d,s,e)
  if(r.reason==='post_sin_regla')return r
  const key=proyeccion(r.snapshot,e)
  const history=[...s.configHistory,key]
  const next={...r.snapshot,stepCount:s.stepCount+1,configHistory:history}
  // Se incluye esta aparición. La recomendación de la sección 6 incluye los DENY.
  if(history.filter(h=>h===key).length>=d.limits.maxRepeatConfig){
    const state=d.haltStates.onLoop
    return {...r,decision:'HALT_REJECT',nextState:state,snapshot:{...next,state},reason:'maxRepeatConfig',allowedActions:[]}
  }
  return {...r,snapshot:next}
}
