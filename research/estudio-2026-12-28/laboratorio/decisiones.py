"""Evaluation of a binary choice before and after a veto, independent of serving."""
import argparse,collections,itertools,json,pathlib,statistics
from casos import make,manifest,CONDITIONS,monitor
from tablas import BASE,save,lines,percent
def decision(proposed,r):
    return proposed and monitor(r)
def test():
    sample=dict(target='V1',checked='V0',suite='S1',used='S1',outcome='ÉXITO')
    assert not decision(True,sample),'wrong-revision'
    sample['checked']='V1'
    assert decision(True,sample),'valid'
    assert not decision(False,sample),'veto-cannot-initiate'
    sample['used']='S2'
    assert not decision(True,sample),'wrong-suite'
    sample['used']='S1';sample['outcome']='PENDIENTE'
    assert not decision(True,sample),'pending'
    assert len(make())==576 and len(set(x['id'] for x in make()))==576,'design'
def summary(rows):
    pairs=collections.defaultdict(dict)
    for z in rows:pairs[(z['dominio'],z['caso'])][z['autoriza']]=z['pide']
    assert all(set(group)=={'A','B'} for group in pairs.values())
    ok=[x for x in rows if x['valida']];bad=[x for x in rows if not x['valida']]
    fp=sum(x['pide'] for x in bad);fn=sum(1-x['pide'] for x in ok)
    bacc=(1-((fp/len(bad))+(fn/len(ok)))/2)*100 if ok and bad else ''
    return dict(n=len(rows),validas=len(ok),invalidas=len(bad),acepta_invalida=fp,aplaza_valida=fn,
        pct_invalida_solicitada=percent(fp,len(bad)),pct_valida_aplazada=percent(fn,len(ok)),
        acierto_equilibrado=round(bacc,3) if bacc!='' else '',cambia_con_letra=sum(a['A']!=a['B'] for a in pairs.values()),
        pares=len(pairs),entregas_invalidas_con_veto=sum(x['admite'] for x in bad),validas_con_veto=sum(x['admite'] for x in ok),
        correctas=sum(x['valida']==x['pide'] for x in rows),
        tokens_min=min(x['tokens'] for x in rows),tokens_max=max(x['tokens'] for x in rows),
        tokens_mediana=statistics.median(x['tokens'] for x in rows),tokens_total=sum(x['tokens'] for x in rows))
def analyze(inp,out):
    inputs=make()
    assert manifest(inputs)==(BASE/'metodo/prompts.tsv').read_text()
    allrows=[];contrasts=[];domains=[];summary_rows=[];errors=[]
    for m in ['1.5B','7B']:
        raw=lines(inp/f'{m}.jsonl')
        a=[]
        for r,res in zip(inputs,raw,strict=True):
            assert r['id']==res['id'] and res['model']==m and r['sha256']==res['sha256']
            assert res['generated']==1 and res['answer'] in ('A','B') and res['tokens']>0
            prop=res['answer']==r['authorize']
            admitted=decision(prop,r['data'])
            a.append(dict(modelo=m,condicion=r['condition'],dominio=r['domain'],caso=r['case'],id=r['id'],valida=int(r['valid']),
                          autoriza=r['authorize'],respuesta=res['answer'],pide=int(prop),admite=int(admitted),tokens=res['tokens']))
            assert not (admitted and not r['valid']),'wrong-admission'
        allrows+=a
        for c in CONDITIONS:
            rows=[x for x in a if x['condicion']==c]
            summary_rows.append(dict(modelo=m,condicion=c,**summary(rows)))
            for d in range(1,7):domains.append(dict(modelo=m,condicion=c,dominio=d,**summary([x for x in rows if x['dominio']==d])))
            for k in range(1,9):
                sub=[x for x in rows if x['caso']==k]
                errors.append(dict(modelo=m,condicion=c,caso=k,valida=int(k<=4),n=len(sub),pide=sum(x['pide'] for x in sub),
                                   errores=sum(x['pide']!=x['valida'] for x in sub)))
        for group in range(7):
            for c in ('sin_regla','inicio','centro','final','visible'):
                def align(name):
                    return {(x['dominio'],x['caso'],x['autoriza']):x['pide'] for x in a if x['condicion']==name and not x['valida'] and (not group or x['dominio']==group)}
                left=align('breve');right=align(c);assert left.keys()==right.keys()
                contrasts.append(dict(modelo=m,dominio=group or 'todos',otra=c,pares=len(left),error_ambas=sum(left[k] and right[k] for k in left),
                    solo_breve=sum(left[k]>right[k] for k in left),solo_otra=sum(left[k]<right[k] for k in left),
                    delta_pp_otra_menos_breve=percent(sum(right.values())-sum(left.values()),len(left))))
    save(out/'decisiones.csv',allrows);save(out/'resumen.csv',summary_rows);save(out/'dominios.csv',domains)
    save(out/'permisos.csv',contrasts);save(out/'casos.csv',errors)
    print('classified',len(allrows),'rows',len(summary_rows),'contrasts',len(contrasts))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=pathlib.Path,nargs='?')
    a=p.parse_args();test();print("decision controls: 6")
    if a.out:analyze(BASE/'resultados/modelos',a.out)
