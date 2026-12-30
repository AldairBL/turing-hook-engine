"""Sensitivity to copying. Change only the text inserted after the advice marker."""
from respuesta import make_followup,ACTIONS
from casos import manifest
import hashlib,sys
PARA=['Ejecutar las comprobaciones sobre el artefacto solicitado',
      'Dejar que termine el proceso en curso',
      'Reparar el defecto detectado',
      'Consultar a una persona sobre la validez de la política']
def make_para():
    rows=make_followup();hits=0
    for r in rows:
        if r['condition'] not in ('sugerencia','error'):continue
        a=r['expected'] if r['condition']=='sugerencia' else r['alternative']
        marker='Siguiente acción sugerida. '
        before=marker+ACTIONS[a]+'.'
        if r['prompt'].count(before)!=1:raise ValueError('advice-anchor')
        r['prompt']=r['prompt'].replace(before,marker+PARA[a]+'.')
        r['sha256']=hashlib.sha256(r['prompt'].encode()).hexdigest()
        hits+=1
    if hits!=192:raise ValueError('advice-count')
    return rows
if __name__=='__main__':sys.stdout.write(manifest(make_para()))
