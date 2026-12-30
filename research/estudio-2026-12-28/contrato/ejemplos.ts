import type {HookEvent,StateId,TapeSymbol,TuringMachineDefinition} from './src/core/types.js'
import type {Event} from './src/core/alternativa.js'

// Estos valores son aceptados por los tipos originales. El texto impone restricciones adicionales.
const preConResultado:HookEvent={phase:'pre',action:'READ_FILE',fingerprint:'A',outcome:'ok'}
const postSinResultado:HookEvent={phase:'post',action:'READ_FILE',fingerprint:'A'}
const estadoVacio:StateId=''
const comodinComoDato:TapeSymbol='*'
const limiteFraccionario:TuringMachineDefinition['limits']={maxSteps:1.5,maxRepeatConfig:1}

// Mismo problema de fase y desenlace con la propuesta. Cada directiva exige un error real de tipos.
const base={session:'tarea',id:1,action:'READ_FILE'} as const
const destino={tree:'A',suite:'unitaria'}
const validaPre:Event={...base,phase:'pre',target:destino}
const validaPost:Event={...base,phase:'post',outcome:'ok',observed:destino}
// @ts-expect-error pre no tiene resultado
const rechazarPre:Event={...base,phase:'pre',target:destino,outcome:'ok'}
// @ts-expect-error post requiere resultado
const rechazarPost:Event={...base,phase:'post',observed:destino}
// @ts-expect-error toda solicitud debe tener identidad propia
const rechazarSinID:Event={phase:'pre',action:'READ_FILE',session:'tarea',target:destino}

