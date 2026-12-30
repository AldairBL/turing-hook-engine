// Único lector del Markdown. Los núcleos trabajan exclusivamente con valores recibidos.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const input = fs.readFileSync(new URL('../fuentes/contrato-5-tupla.md',import.meta.url))
const sha=createHash('sha256').update(input).digest('hex')
assert.equal(sha,'00709c7a7f7689f669ab2000ef8e840e6ffdc81b75197cbf03efb224ef3d215f')
const md=input.toString('utf8'),fence=String.fromCharCode(96).repeat(3)
const types=md.split('\n'+fence+'ts\nexport type StateId = string;\n')[1].split('\n'+fence)[0]
assert.equal('export type StateId = string;\n'+types+'\n',fs.readFileSync(new URL('src/core/types.ts',import.meta.url),'utf8'))
const lines=md.split('\n')
const rules=lines.filter(t=>t.startsWith('| `')&&!t.startsWith('| `from`')).map(t=>{
  const [from,phase,on,outcome,read,to,write,move]=t.split('|').slice(1,-1).map(x=>x.trim().replaceAll('`',''))
  return {from,phase,on,...(outcome==='—'?{}:{outcome}),read,to,...(write==='*(keep)*'?{}:{write}),move}
})
assert.equal(rules.length,7,'extracto-de-siete-reglas')
const example=md.split('\n## 5. ')[1].split('\n## 6. ')[0]
const lists=Array.from(example.matchAll(/`(\[[^\n]*?\])`/g),m=>JSON.parse(m[1]))
const [states,tapeAlphabet,acceptStates,rejectStates]=lists
assert.deepEqual([states.length,tapeAlphabet.length,acceptStates.length,rejectStates.length],[8,5,1,2])
const initialState=example.match(/q_0\$\:\*\* `"(\w+)"`/)[1]
export const contrato={states,tapeAlphabet,initialState,acceptStates,rejectStates,
  haltStates:{onLoop:'HALT_LOOP',onMaxSteps:'HALT_MAX_STEPS'},
  limits:{maxSteps:32,maxRepeatConfig:8},transitions:rules}
export const pre=(action,fingerprint=action)=>({phase:'pre',action,fingerprint})
export const post=(action,outcome='ok',fingerprint=action)=>({phase:'post',action,outcome,fingerprint})
export const [READ,EDIT,TEST,COMMIT]=['READ_FILE','EDIT_FILE','RUN_TESTS','GIT_COMMIT']
export const ops=[READ,EDIT,TEST,COMMIT]
export const a={tree:'A',suite:'calculo'},b={tree:'B',suite:'calculo'}
export const solicitud=(action,id,target=a,session='trabajo')=>({phase:'pre',action,id,session,target})
export const respuesta=(r,outcome='ok',observed=r.target)=>({phase:'post',action:r.action,id:r.id,session:r.session,outcome,observed})
export const limits=(maxSteps=32,maxRepeatConfig=8)=>({...contrato,limits:{maxSteps,maxRepeatConfig}})
export function freeze(o){
  if(o&&typeof o==='object'){Object.freeze(o);for(const k of Object.keys(o))freeze(o[k])}
  return o
}
freeze(contrato)
