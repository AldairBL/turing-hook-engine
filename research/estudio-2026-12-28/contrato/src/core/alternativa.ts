// Propuesta de contraste para el flujo de una sola operación pendiente.
// No implementa una CLI. La identidad del candidato y el resultado deben venir del verificador.
export type Target = Readonly<{tree:string,suite:string}>
type Action = 'READ_FILE'|'EDIT_FILE'|'RUN_TESTS'|'GIT_COMMIT'
type Request = Readonly<{session:string,id:number,action:Action}>
export type Pre = Request & Readonly<{phase:'pre',target:Target,outcome?:never}>
export type Post = Request & Readonly<{phase:'post',outcome:'ok'|'fail'|'unknown',observed:Target|null}>
export type Event = Pre|Post
type State = 'IDLE'|'CONTEXT_READ'|'EDITING'|'TESTING'|'VERIFIED'|'COMMITTING'|'DONE'|'REVIEW'
export type Session=Readonly<{
  session:string, maxAttempts:number, attempts:number, state:State, pending:Pre|null, receipt:Target|null
}>
type Result=Readonly<{snapshot:Session,disposition:'PERMIT'|'DENY'|'RECORD'|'IGNORE',reason:string}>
export function nueva(session:string,maxAttempts:number):Session {
  if(!session.trim()||!Number.isSafeInteger(maxAttempts)||maxAttempts<1)throw new Error('sesion')
  return {session,maxAttempts,attempts:0,state:'IDLE',pending:null,receipt:null}
}
function coincide(a:Target|null,b:Target|null):boolean{
  return !!(a&&b&&a.tree&&a.suite&&a.tree===b.tree&&a.suite===b.suite)
}
function result(snapshot:Session,disposition:Result['disposition'],reason:string):Result {
  return {snapshot,disposition,reason}
}
function solicitar(s:Session,e:Pre):Result{
  if(s.state==='DONE'||s.state==='REVIEW')return result(s,'DENY','sesion_cerrada')
  if(s.attempts>=s.maxAttempts)return result(s,'DENY','sin_cupo')
  const n:Session={...s,attempts:s.attempts+1}
  if(s.pending)return result(n,'DENY','intento_pendiente')
  if(e.session!==s.session||e.id!==n.attempts)return result(n,'DENY','identidad_invalida')
  if(!e.target?.tree||!e.target.suite)return result(n,'DENY','falta_candidato')
  const permit=(state:State,receipt:Target|null)=>result({...n,state,receipt,pending:{...e,target:{...e.target}}},'PERMIT','iniciar')
  if(e.action==='READ_FILE'&&s.state==='IDLE')return permit(s.state,null)
  if(e.action==='EDIT_FILE'&&['CONTEXT_READ','EDITING','VERIFIED'].includes(s.state))return permit(s.state,null)
  if(e.action==='RUN_TESTS'&&['EDITING','VERIFIED'].includes(s.state))return permit('TESTING',null)
  if(e.action==='GIT_COMMIT'&&s.state==='VERIFIED') {
    if(!coincide(s.receipt,e.target))return result({...n,receipt:null,state:'EDITING'},'DENY','prueba_no_vigente')
    return permit('COMMITTING',s.receipt)
  }
  return result(n,'DENY','fuera_de_orden')
}
function registrar(s:Session,e:Post):Result{
  const r=s.pending
  if(!r||e.session!==s.session||r.id!==e.id||r.action!==e.action)return result(s,'IGNORE','sin_correspondencia')
  const close=(state:State,receipt:Target|null,why:string)=>result({...s,pending:null,state,receipt},'RECORD',why)
  if(e.outcome!=='ok'&&e.outcome!=='fail')return close('REVIEW',null,'resultado_desconocido')
  const ok=e.outcome==='ok'
  if(e.action==='READ_FILE')return close(ok?'CONTEXT_READ':'IDLE',null,ok?'lectura':'fallo_lectura')
  if(e.action==='EDIT_FILE')return close(ok?'EDITING':'IDLE',null,ok?'edicion':'releer_tras_fallo')
  if(e.action==='RUN_TESTS'){
    if(ok&&coincide(e.observed,r.target))return close('VERIFIED',{...r.target},'evidencia_vigente')
    return close('EDITING',null,ok?'objeto_distinto':'fallo_prueba')
  }
  if(!ok)return close('EDITING',null,'fallo_commit')
  if(!coincide(e.observed,r.target))return close('REVIEW',null,'efecto_no_confirmado')
  return close('DONE',s.receipt,'commit_confirmado')
}
// Un post no abre un intento, incluso si el último pre consumió el cupo.
export function avanzar(s:Session,e:Event):Result{
  return e.phase==='pre'?solicitar(s,e):registrar(s,e)
}
