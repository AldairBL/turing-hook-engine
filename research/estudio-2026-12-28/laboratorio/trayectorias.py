"""Retrospective replay on equality codes. No execution of actions."""
import argparse,collections,json,random,statistics,pathlib
from tablas import BASE,save,lines,percent,quantile,dump
RULES=['P2','A2','D2','D3','P3','S2','B10','B20','B40','B80']
def alerts(seq):
    seen=collections.Counter()
    n=len(seq);signals={k:None for k in RULES}
    prev=None;run=0
    for i,(a,b,c) in enumerate(seq,1):
        pair=(a,b)
        if a:
            seen[a]+=1
            if seen[a]==2:signals['A2']=min(signals['A2'] or n,i-1)
        if not a or not b:prev=None;run=0;continue
        seen[pair]+=1
        run=run+1 if prev==pair else 1
        prev=pair
        if c:seen[a,b,c]+=1
        for k,cond in [('P2',seen[pair]==2),('P3',seen[pair]==3),('D2',run==2),('D3',run==3),('S2',c and seen[a,b,c]==2)]:
            if cond and i<n and signals[k] is None:signals[k]=i
    for k in RULES[6:]:
        if n>int(k[1:]):signals[k]=int(k[1:])
    return signals
def test():
    A=[1,1,1];B=[1,2,1];C=[2,3,1];U=[1,0,1];Z=[0,1,2]
    assert alerts([A,B,C])['P2'] is None,'pair-not-action'
    assert alerts([A,B,C])['A2']==1,'before-second'
    assert alerts([A,A])['P2'] is None,'last'
    assert alerts([A,C,A,B])['P2']==3 and alerts([A,C,A,B])['D2'] is None,'separate'
    assert alerts([A,A,A,C])['D3']==3 and alerts([A,A,A,C])['D2']==2,'consecutive'
    assert alerts([A,C,A,C,A,B])['P3']==5,'third separated'
    assert alerts([A,[1,1,2],B])['S2'] is None and alerts([A,A,C])['S2']==2,'state'
    assert alerts([Z,Z,U,U,A])['P2'] is None,'absent'
    assert alerts([A]*10)['B10'] is None and alerts([A]*11)['B10']==10,'boundary'
def summary(rows,group,key,window=None):
    n=len(rows)
    yes=[x for x in rows if x['resuelta']]
    hit=[x for x in rows if x[key] and (window is None or x[key]<=window)]
    hit_yes=[x for x in hit if x['resuelta']]
    suffix=[x['pasos']-x[key] for x in hit]
    return dict(grupo=group,regla=key,n=n,tareas=len(set(x['tarea'] for x in rows)),pasos=sum(x['pasos'] for x in rows),
        resueltas=len(yes),alarmas=len(hit),resueltas_con_alarma=len(hit_yes),tareas_resueltas_con_alarma=len(set(x['tarea'] for x in hit_yes)),
        pct_resueltas_marcadas=percent(len(hit_yes),len(yes)),pct_sin_resolucion_marcadas=percent(len(hit)-len(hit_yes),n-len(yes)),
        pct_alarmas_resueltas=percent(len(hit_yes),len(hit)),pasos_posteriores=sum(suffix),
        mediana_pasos_posteriores=statistics.median(suffix) if suffix else '',
        pasos_posteriores_resueltas=sum(x['pasos']-x[key] for x in hit_yes))
def bootstrap(rows):
    groups=collections.defaultdict(list)
    for t in rows:groups[t['tarea']].append(t)
    g=[]
    for task in sorted(groups):
        v=groups[task];r=sum(x['resuelta'] for x in v);hr=sum(x['resuelta'] and bool(x['P2']) for x in v)
        g.append((r,hr,len(v)-r,sum(bool(x['P2']) for x in v)-hr))
    seed=random.Random(2812);percentages=[[],[],[]]
    for _ in range(10000):
        yes,h_yes,no,h_no=map(sum,zip(*seed.choices(g,k=len(g))))
        for s,p in zip(percentages,[h_yes/yes,h_no/no,h_no/no-h_yes/yes]):s.append(100*p)
    return [dict(variable=k,p025=round(quantile(v,.025),3),p50=round(quantile(v,.5),3),p975=round(quantile(v,.975),3)) for k,v in zip(['resueltas_P2_pct','sin_resolucion_P2_pct','diferencia_sin_menos_con_pp'],percentages)]
def analyze(inp,out):
    raw=lines(inp/'igualdades.jsonl');meta=json.loads((inp/'series.json').read_text())
    groups={j['series']:j for j in meta['series']}
    rows=[];first=[];quality=[]
    for r in raw:
        if not r.get('sequence'):raise ValueError('Missing trajectory')
        n=len(r['sequence']);task=r['task'];g=r['series']
        assert (task in groups[g]['resolved_ids'])==r['resolved']
        flags=alerts(r['sequence'])
        rows.append(dict(serie=g,tarea=task,resuelta=int(r['resolved']),pasos=n,**flags))
        if flags['P2']:
            t=flags['P2'];target=r['sequence'][t-1]
            j=next(j for j,a in enumerate(r['sequence'],1) if a[:2]==target[:2])
            first.append(dict(serie=g,tarea=task,resuelta=int(r['resolved']),primer_par=j,segunda_vez=t,pasos=n,
                              estado_coincidente=int(bool(target[2]) and target[2]==r['sequence'][j-1][2]),fuente=groups[g]['base_url']+task+'.traj'))
    assert len(set((x['serie'],x['tarea']) for x in rows))==len(rows)
    sets={k:{x['tarea'] for x in rows if x['serie']==k} for k in groups}
    common=set.intersection(*sets.values());alltasks=set.union(*sets.values())
    for k,g in groups.items():
        r=[x for x in raw if x['series']==k]
        assert len(r)==g['available'] and not g['missing_resolved']
        quality.append(dict(serie=k,archivos=len(r),ausentes=len(alltasks-sets[k]),resoluciones_sin_archivo=len(g['missing_resolved']),
          pasos=sum(len(x['sequence']) for x in r),**{label:sum(v[idx]==0 for x in r for v in x['sequence']) for idx,label in enumerate(('sin_accion','sin_observacion','sin_estado'))}))
    panels=[('todas',rows,None),('comunes',[x for x in rows if x['tarea'] in common],None),('ventana10',[x for x in rows if x['pasos']>10],10)]
    panels.extend((k,[x for x in rows if x['serie']==k],None) for k in groups)
    tables=[summary(v,k,rule,w) for k,v,w in panels for rule in RULES if w is None or rule in ('P2','D2','D3','P3','S2')]
    save(out/'trayectorias.csv',rows);save(out/'coincidencias.csv',first);save(out/'alertas.csv',tables);save(out/'calidad.csv',quality)
    save(out/'sensibilidad.csv',bootstrap(rows))
    print('External traces',len(rows),sum(x['pasos'] for x in rows),'steps',len(common),'common tasks')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=pathlib.Path,nargs='?')
    a=p.parse_args();test();print('trajectory controls: 9')
    if a.out:analyze(BASE/'resultados/externo',a.out)
