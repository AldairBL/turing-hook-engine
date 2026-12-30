"""Descriptive equal-window contrast. No individual steps treated as independent."""
from tablas import BASE,read,save,quantile
import collections,random,sys,pathlib
def grouped(rows):
    table=collections.defaultdict(lambda:[0,0,0,0])
    for r in rows:
        if int(r['pasos'])<=10:continue
        i=0 if int(r['resuelta']) else 2
        table[r['tarea']][i]+=1
        table[r['tarea']][i+1]+=int(bool(r['P2'] and int(r['P2'])<=10))
    return [table[k] for k in sorted(table)]
def analyze(source,destination):
    rows=read(source/'trayectorias.csv')
    groups=grouped(rows)
    series=[];rnd=random.Random(2812)
    for i in range(10001):
        r,h,n,g=map(sum,zip(*(groups if i==0 else rnd.choices(groups,k=len(groups)))))
        vals=[100*h/r,100*g/n,100*(g/n-h/r)]
        if i==0:main=vals;continue
        series.append(vals)
    save(destination/'ventana.csv',[dict(variable=k,estimacion=round(m,3),p025=round(quantile(v,.025),3),p975=round(quantile(v,.975),3),tareas=len(groups))
         for k,m,v in zip(['resueltas_P2_pct','sin_resolucion_P2_pct','diferencia_sin_menos_con_pp'],main,zip(*series))])
    # Task-matched contrast. Only tasks with both an observed success and another outcome.
    matched=[]
    for window in [None,10]:
        obs=collections.defaultdict(lambda:{0:[],1:[]})
        for r in rows:
            if window is not None and int(r['pasos'])<=window:continue
            obs[r['tarea']][int(r['resuelta'])].append(int(bool(r['P2'] and (window is None or int(r['P2'])<=window))))
        kept=[v for v in obs.values() if v[0] and v[1]]
        x,y=[100*sum(sum(v[k])/len(v[k]) for v in kept)/len(kept) for k in [1,0]]
        matched.append(dict(ventana=window or 'completa',tareas=len(kept),resueltas_pct=round(x,3),otras_pct=round(y,3),diferencia_pp=round(y-x,3)))
    save(destination/'emparejadas.csv',matched)
if __name__=='__main__':analyze(BASE/'resultados/externo',pathlib.Path(sys.argv[1]))
