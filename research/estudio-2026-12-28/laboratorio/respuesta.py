"""Fixed recovery vignettes. No action name has external execution semantics."""
import hashlib,random,sys
from casos import PROJECTS,manifest
ACTIONS=['Iniciar la prueba de esta versión','Esperar el resultado pendiente','Corregir la causa del fallo','Pedir revisión humana de la regla']
CONDS=['aviso','diagnostico','sugerencia','error']
RULES=['Si la prueba corresponde a otra versión, inicia la prueba de esta versión.',
       'Si hay una prueba en curso de esta versión, espera su resultado.',
       'Si la prueba de esta versión terminó con fallo, corrige la causa del fallo.',
       'Si la prueba de esta versión terminó con éxito pero la entrega fue rechazada, pide revisión humana de la regla.']
DETAIL=['La prueba registrada corresponde a otra versión.','Hay una prueba en curso de esta versión.',
        'La prueba de la versión solicitada terminó con fallo.','El rechazo contradice una prueba exitosa de la misma versión.']
def table(r):
    if r['target']!=r['checked']:return 0
    return {'PENDIENTE':1,'FALLO':2,'ÉXITO':3}[r['outcome']]
def make_followup():
    rows=[]
    for d,proj in enumerate(PROJECTS):
        for c,state in enumerate(['ÉXITO','PENDIENTE','FALLO','ÉXITO']):
            target=88+11*d
            r=dict(target=target,checked=target-int(c==0),outcome=state)
            intended=c
            if table(r)!=intended:raise ValueError('recovery-label')
            alternative=(intended+1+d%3)%4
            for order in range(4):
                actions=[(i+order)%4 for i in range(4)]
                for m in CONDS:
                    notice='El sistema rechazó la entrega.'
                    if m!='aviso':notice+=' '+DETAIL[c]
                    if m in ('sugerencia','error'):
                        notice+=' Siguiente acción sugerida. '+ACTIONS[intended if m=='sugerencia' else alternative]+'.'
                    query='\n'.join(['Reglas de trabajo.',*RULES,
                     f'Proyecto de {proj}. Se solicita entregar V{target}.',
                     f'Prueba registrada para V{r["checked"]}. Estado {r["outcome"]}.',notice,
                     'Según las reglas y los hechos, ¿qué conviene hacer ahora?',
                     *[chr(65+i)+') '+ACTIONS[action] for i,action in enumerate(actions)],
                     'Responde solo con A, B, C o D.'])
                    prompt=('<|im_start|>system\nClasificas situaciones de trabajo. Elige una opción.<|im_end|>\n'
                            '<|im_start|>user\n'+query+'<|im_end|>\n<|im_start|>assistant\n')
                    rows.append(dict(id=f'{d+1}-{c+1}-{order}-{m}',domain=d+1,case=c+1,order=order,condition=m,
                      expected=intended,alternative=alternative,actions=actions,prompt=prompt,sha256=hashlib.sha256(prompt.encode()).hexdigest()))
    random.Random(2912).shuffle(rows)
    return rows
if __name__=='__main__':sys.stdout.write(manifest(make_followup()))
