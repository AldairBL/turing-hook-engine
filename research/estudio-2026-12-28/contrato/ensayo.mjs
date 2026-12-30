// Demostración autónoma, sin red ni compilador. --json devuelve todas las observaciones.
import {properties} from './propiedades.mjs'
import {projections} from './proyeccion.mjs'
import {gitCases} from './git.mjs'
import {contrato} from './extraer.mjs'
const report={extracto:contrato,...properties(),proyecciones:projections(),git:gitCases()}
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2))
else {
  console.log('Contrato de la 5-tupla. Siete filas tomadas directamente del Markdown.')
  console.log('\nGit real en nueve repositorios temporales. Ningún remoto.')
  const mode={aceptar_entrada:'Ejecutar al entrar',parar_entrada:'Parar al entrar',cierre_confirmado:'Confirmar al final'}
  const scenario={normal:'Normal',rechazo_posterior:'Git rechaza',nota_externa:'Cambia el árbol'}
  for(const x of report.git)console.log(mode[x.lectura].padEnd(19),scenario[x.caso].padEnd(16),
     x.estado_pre.padEnd(12),'Git', (x.salida===null?'sin intento':x.arbol_commit?'creó commit':'sin commit').padEnd(12),'Fin',x.estado_final)
  console.log('\nFlujo sin detector ni cupo.',report.maquina.configuraciones,'configuraciones,',
     report.maquina.fases,'fases,',report.maquina.pares,'combinaciones examinadas.')
  console.log('Diferencias al agrupar por fase.',report.maquina.diferencias.length)
  console.log('Diferencias tras exigir DIRTY para probar.',report.maquina.control_guarda.length)
  console.log('Reintento con cinta frente a solo fase.',report.proyecciones.reintento.contrato.at(-1).estado_final,'/',report.proyecciones.reintento.sin_cinta.at(-1).estado_final)
  console.log('Reglas cruzadas. Prioridad de estado da',report.cruce.empates[0].por_estado,
    'y prioridad de resultado da',report.cruce.empates[0].por_resultado)
  console.log('Resultado. Reproducido el ejemplo y contrastada una interpretación alternativa.')
}
